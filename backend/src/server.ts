import dns from 'node:dns';
import { createApp } from './app.js';
import { env, logger } from './config/env.js';
import { closeDatabaseConnections } from './config/supabase.js';

dns.setDefaultResultOrder('ipv4first');

const { app } = createApp();

const server = app.listen(env.PORT, env.HOST, () => {
  logger.info(
    { port: env.PORT, host: env.HOST, env: env.NODE_ENV },
    'MUSK MINE backend server listening',
  );
});

async function shutdown(signal: string): Promise<void> {
  logger.info({ signal }, 'Graceful shutdown initiated');
  server.close(async () => {
    await closeDatabaseConnections();
    logger.info('HTTP server and database connections closed');
    process.exit(0);
  });

  setTimeout(() => {
    logger.error('Forced shutdown after timeout');
    process.exit(1);
  }, 10_000).unref();
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
