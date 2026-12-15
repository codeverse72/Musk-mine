import cors from 'cors';
import express, { Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { env, getAllowedOrigins, logger } from './config/env.js';
import { checkDatabaseHealth } from './config/supabase.js';
import { createRepository, Repository } from './database/index.js';
import { errorHandler } from './middleware/errorHandler.js';
import { generalRateLimiter } from './middleware/rateLimiter.js';
import { createRootRouter } from './routes/index.js';
import { ChainVerifierRegistry } from './services/blockchain/index.js';

export interface CreateAppOptions {
  repo?: Repository;
  verifiers?: ChainVerifierRegistry;
}

export function createApp(options?: CreateAppOptions): { app: Express; repo: Repository } {
  const repo = options?.repo ?? createRepository();
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
    }),
  );

  const allowedOrigins = getAllowedOrigins();
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        if (env.NODE_ENV === 'test' || env.NODE_ENV === 'development') {
          if (origin.startsWith('http://localhost') || origin.startsWith('http://127.0.0.1')) {
            return callback(null, true);
          }
        }
        if (allowedOrigins.includes(origin.replace(/\/+$/, ''))) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Telegram-Init-Data',
        'Idempotency-Key',
      ],
    }),
  );

  if (env.NODE_ENV !== 'test') {
    app.use(pinoHttp({ logger }));
  }

  app.use(express.json({ limit: '256kb' }));
  app.use(generalRateLimiter);

  app.get('/health', async (_req, res) => {
    const db = await checkDatabaseHealth();
    res.status(db.ok ? 200 : 503).json({
      status: db.ok ? 'ok' : 'degraded',
      service: 'musk-mine-backend',
      environment: env.NODE_ENV,
      database: {
        ok: db.ok,
        mode: db.mode,
        ...(db.ok || !db.error ? {} : { error: db.error }),
      },
      timestamp: new Date().toISOString(),
    });
  });

  app.use(createRootRouter(repo, { verifiers: options?.verifiers }));

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      error: { code: 'NOT_FOUND', message: 'Endpoint not found' },
      message: 'Endpoint not found',
    });
  });

  app.use(errorHandler);

  return { app, repo };
}
