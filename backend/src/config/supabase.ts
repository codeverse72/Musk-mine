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

export function getPgPool(): Pool | null {
  if (!env.DATABASE_URL) {
    return null;
  }
  if (!pgPool) {
    const config: PoolConfig = {
      connectionString: env.DATABASE_URL,
      max: env.NODE_ENV === 'production' ? 10 : 5,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl:
        env.DATABASE_URL.includes('localhost') || env.DATABASE_URL.includes('127.0.0.1')
          ? false
          : { rejectUnauthorized: false },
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
    return {
      ok: false,
      mode: 'postgres',
      error: err instanceof Error ? err.message : 'Database ping failed',
    };
  }
}

export async function closeDatabaseConnections(): Promise<void> {
  if (pgPool) {
    await pgPool.end();
    pgPool = null;
  }
}
