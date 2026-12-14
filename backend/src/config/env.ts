import dotenv from 'dotenv';
import { z } from 'zod';
import pino from 'pino';

dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  HOST: z.string().default('0.0.0.0'),

  BOT_TOKEN: z.string().default(''),
  BOT_USERNAME: z.string().default('MuskMineBot'),
  TELEGRAM_INIT_DATA_MAX_AGE_SECONDS: z.coerce.number().int().positive().default(86400),

  SUPABASE_URL: z.string().default(''),
  SUPABASE_SERVICE_ROLE_KEY: z.string().default(''),
  DATABASE_URL: z.string().default(''),

  JWT_SECRET: z.string().default('dev-jwt-secret-change-in-production-min-32-chars'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  ADMIN_JWT_SECRET: z.string().default('dev-admin-jwt-secret-change-in-production-min-32'),
  ADMIN_SETUP_SECRET: z.string().default(''),

  FRONTEND_URL: z.string().default('https://musk-mine.vercel.app'),

  TREASURY_TON_ADDRESS: z.string().default(''),
  TON_API_BASE_URL: z.string().default('https://toncenter.com/api/v3'),
  TON_API_KEY: z.string().default(''),
  USDT_TON_MASTER: z.string().default('EQCxE6mUtQJKFnGfaROTKOt1lZbDiiX1kCixRv7Nw2Id_sDs'),

  TREASURY_TRC20_ADDRESS: z.string().default(''),
  TRONGRID_API_BASE_URL: z.string().default('https://api.trongrid.io'),
  TRONGRID_API_KEY: z.string().default(''),
  USDT_TRC20_CONTRACT: z.string().default('TR7NHqjeKQxGTCi8q8ZY4pL8otSzgjLj6t'),

  TREASURY_BEP20_ADDRESS: z.string().default(''),
  BSC_RPC_URL: z.string().default('https://bsc-dataseed.binance.org'),
  USDT_BEP20_CONTRACT: z.string().default('0x55d398326f99059fF775485246999027B3197955'),
  MIN_DEPOSIT_CONFIRMATIONS: z.coerce.number().int().min(1).default(3),

  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

export type AppEnv = z.infer<typeof EnvSchema>;

export function parseEnv(source: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = EnvSchema.parse(source);
  if (parsed.NODE_ENV === 'production') {
    const missing: string[] = [];
    if (!parsed.BOT_TOKEN) missing.push('BOT_TOKEN');
    if (!parsed.DATABASE_URL) missing.push('DATABASE_URL');
    if (parsed.JWT_SECRET.startsWith('dev-')) missing.push('JWT_SECRET');
    if (parsed.ADMIN_JWT_SECRET.startsWith('dev-')) missing.push('ADMIN_JWT_SECRET');
    if (missing.length > 0) {
      throw new Error(`Missing required production environment variables: ${missing.join(', ')}`);
    }
  }
  return parsed;
}

export const env = parseEnv();

export const logger = pino({
  level: env.NODE_ENV === 'test' ? 'silent' : env.LOG_LEVEL,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers["x-telegram-init-data"]',
      '*.botToken',
      '*.password',
      '*.passwordHash',
      '*.totpSecret',
    ],
    censor: '[REDACTED]',
  },
});

export function getAllowedOrigins(): string[] {
  return env.FRONTEND_URL.split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}
