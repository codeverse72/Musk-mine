import { Router } from 'express';
import { env, logger } from '../../config/env.js';

export async function sendTelegramBotNotification(
  telegramId: number,
  text: string,
): Promise<boolean> {
  if (!env.BOT_TOKEN) return false;
  try {
    const resp = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: telegramId, text }),
      signal: AbortSignal.timeout(5000),
    });
    return resp.ok;
  } catch (err) {
    logger.warn({ err, telegramId }, 'Failed to send Telegram notification');
    return false;
  }
}

export function createNotificationsModule(): Router {
  const router = Router();
  router.get('/status', (_req, res) => {
    res.json({
      success: true,
      telegramBotConfigured: Boolean(env.BOT_TOKEN),
      botUsername: env.BOT_USERNAME,
    });
  });
  return router;
}
