import { timingSafeEqual } from 'node:crypto';
import process from 'node:process';
import { metric } from '@vercel/functions';

interface TelegramMessage {
  message_id: number;
  text?: string;
  chat: {
    id: number;
    type: string;
  };
  from?: {
    first_name?: string;
  };
}

interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
}

const DEFAULT_MINI_APP_URL = 'https://musk-mine.vercel.app';

/** Performs a constant-time comparison for Telegram webhook secret tokens. */
function isValidWebhookSecret(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/** Builds the Mini App launch URL, preserving an optional referral parameter. */
function buildLaunchUrl(baseUrl: string, startParam?: string): string {
  const cleanBase = baseUrl.trim().replace(/\/+$/, '');
  if (!startParam) return cleanBase;
  const separator = cleanBase.includes('?') ? '&' : '?';
  return `${cleanBase}${separator}ref=${encodeURIComponent(startParam)}`;
}

/** Sends a Telegram message with an inline Web App launch button. */
async function sendLaunchPrompt(
  botToken: string,
  chatId: number,
  firstName: string | undefined,
  launchUrl: string,
  hasReferral: boolean,
): Promise<void> {
  const greeting = firstName ? `Welcome, ${firstName}!` : 'Welcome to MUSK MINE!';
  const text = hasReferral
    ? `${greeting}\n\nYour referral invite is attached. Tap below to launch the MUSK MINE orbital mining mini app.`
    : `${greeting}\n\nTap below to launch the MUSK MINE orbital mining mini app, upgrade rockets, and mine MUSK tokens.`;

  const response = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      reply_markup: {
        inline_keyboard: [
          [
            {
              text: 'Launch MUSK MINE',
              web_app: { url: launchUrl },
            },
          ],
        ],
      },
    }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`Telegram sendMessage failed (${response.status}): ${body}`);
  }
}

export async function POST(request: Request): Promise<Response> {
  const startedAt = performance.now();
  let outcome = 'ignored';
  let commandTag = 'other';

  try {
    const botToken = process.env.TELEGRAM_BOT_TOKEN;
    const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
    if (!botToken || !webhookSecret) {
      console.error('Missing TELEGRAM_BOT_TOKEN or TELEGRAM_WEBHOOK_SECRET configuration.');
      outcome = 'misconfigured';
      return Response.json({ ok: false, error: 'Server misconfigured' }, { status: 500 });
    }

    const headerSecret = request.headers.get('x-telegram-bot-api-secret-token');
    if (!isValidWebhookSecret(headerSecret, webhookSecret)) {
      outcome = 'unauthorized';
      return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 });
    }

    let update: TelegramUpdate;
    try {
      update = (await request.json()) as TelegramUpdate;
    } catch {
      outcome = 'invalid_json';
      return Response.json({ ok: false, error: 'Invalid JSON payload' }, { status: 400 });
    }

    const message = update.message;
    if (!message || message.chat.type !== 'private' || typeof message.text !== 'string') {
      return Response.json({ ok: true });
    }

    const trimmed = message.text.trim();
    const [rawCommand, ...args] = trimmed.split(/\s+/);
    const normalizedCommand = rawCommand.split('@')[0].toLowerCase();
    commandTag = normalizedCommand.startsWith('/start') ? 'start' : 'message';

    const startParam =
      normalizedCommand === '/start' && args.length > 0 ? args[0].slice(0, 64) : undefined;
    const miniAppUrl = process.env.TELEGRAM_MINI_APP_URL || DEFAULT_MINI_APP_URL;
    const launchUrl = buildLaunchUrl(miniAppUrl, startParam);

    await sendLaunchPrompt(
      botToken,
      message.chat.id,
      message.from?.first_name,
      launchUrl,
      Boolean(startParam),
    );

    outcome = 'replied';
    return Response.json({ ok: true });
  } catch (error) {
    outcome = 'error';
    console.error('Telegram webhook handler error:', error);
    return Response.json({ ok: false, error: 'Webhook processing failed' }, { status: 500 });
  } finally {
    metric('telegram_webhook.processed', 1, { outcome, command: commandTag });
    metric('telegram_webhook.duration_ms', performance.now() - startedAt, { outcome });
  }
}
