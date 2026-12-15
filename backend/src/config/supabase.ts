import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { Pool, PoolConfig } from 'pg';
import { env, logger } from './env.js';

let supabaseClient: SupabaseClient | null = null;
let pgPool: Pool | null = null;

export function getSupabaseAdminClient(): SupabaseClient | null {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    return null;
  }
  if (!supabaseClient) {
    supabaseClient = createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return supabaseClient;
}

function sanitizePgError(err: unknown): { code?: string; message: string } {
  if (!err || typeof err !== 'object') {
    return { message: 'Database ping failed' };
  }
  const pgErr = err as { code?: unknown; message?: unknown; errors?: unknown[] };
  const nestedErr =
    Array.isArray(pgErr.errors) && pgErr.errors.length > 0 && typeof pgErr.errors[0] === 'object'
      ? (pgErr.errors[0] as { code?: unknown; message?: unknown })
      : undefined;
  const code =
    typeof pgErr.code === 'string' && pgErr.code.length > 0
      ? pgErr.code
      : typeof nestedErr?.code === 'string'
        ? nestedErr.code
        : undefined;
  const rawMessage =
    typeof pgErr.message === 'string' && pgErr.message.length > 0
      ? pgErr.message
      : typeof nestedErr?.message === 'string' && nestedErr.message.length > 0
        ? nestedErr.message
        : 'Database ping failed';
  const message = rawMessage.replace(/postgres(?:ql)?:\/\/[^\s]+/gi, '[REDACTED_URI]');
  return { code, message };
}

function prepareConnectionString(rawUrl: string): {
  connectionString: string;
  isLocal: boolean;
  host?: string;
  port?: string;
} {
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname;
    const port = parsed.port || '5432';
    const isLocal = host === 'localhost' || host === '127.0.0.1';
    if (!isLocal) {
      // Prevent pg-connection-string sslmode parsing from overriding rejectUnauthorized: false
      parsed.searchParams.delete('sslmode');
      parsed.searchParams.delete('uselibpqcompat');
    }
    return {
      connectionString: parsed.toString(),
      isLocal,
      host,
      port,
    };
  } catch {
    const isLocal = rawUrl.includes('localhost') || rawUrl.includes('127.0.0.1');
    return { connectionString: rawUrl, isLocal };
  }
}

export function getPgPool(): Pool | null {
  if (!env.DATABASE_URL) {
    return null;
  }
  if (!pgPool) {
    const { connectionString, isLocal, host, port } = prepareConnectionString(env.DATABASE_URL);
    logger.info({ host, port, ssl: !isLocal }, 'Initializing PostgreSQL connection pool');
    if (host && /^db\.[a-z0-9]+\.supabase\.co$/i.test(host)) {
      logger.warn(
        { host },
        'DATABASE_URL points to Supabase direct host (IPv6-only on Free tier). On IPv4 environments like Render Free, use the Supabase Session Pooler URL (aws-*.pooler.supabase.com:5432).',
      );
    }
    const config: PoolConfig = {
      connectionString,
      max: env.NODE_ENV === 'production' ? 10 : 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: isLocal ? false : { rejectUnauthorized: false },
    };
    pgPool = new Pool(config);
    pgPool.on('error', (err) => {
      logger.error({ err }, 'Unexpected PostgreSQL pool error');
    });
  }
  return pgPool;
}

export async function checkDatabaseHealth(): Promise<{ ok: boolean; mode: 'postgres' | 'memory'; error?: string }> {
  const pool = getPgPool();
  if (!pool) {
    return { ok: env.NODE_ENV !== 'production', mode: 'memory' };
  }
  try {
    await pool.query('SELECT 1');
    return { ok: true, mode: 'postgres' };
  } catch (err) {
    const { code, message } = sanitizePgError(err);
    const formattedError = code ? `${code}: ${message}` : message;
    logger.error({ errCode: code, errMessage: message }, 'Database health check failed');
    return {
      ok: false,
      mode: 'postgres',
      error: formattedError,
    };
  }
}

export async function closeDatabaseConnections(): Promise<void> {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
}
