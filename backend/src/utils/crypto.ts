import { createHmac, randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto';
import { Decimal } from 'decimal.js';

/**
 * Validates Telegram Mini App WebApp.initData HMAC-SHA256 signature.
 * Spec: https://core.telegram.org/bots/webapps#validating-data-received-via-the-mini-app
 */
export interface VerifiedTelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  photo_url?: string;
  language_code?: string;
}

export interface VerifiedInitData {
  user: VerifiedTelegramUser;
  authDate: number;
  startParam?: string;
  queryId?: string;
}

export function verifyTelegramInitData(
  rawInitData: string,
  botToken: string,
  maxAgeSeconds = 86400,
  nowEpochSeconds = Math.floor(Date.now() / 1000),
): VerifiedInitData {
  if (!rawInitData || typeof rawInitData !== 'string') {
    throw new Error('Missing Telegram initData');
  }
  if (!botToken) {
    throw new Error('Server BOT_TOKEN is not configured');
  }

  const params = new URLSearchParams(rawInitData);
  const hash = params.get('hash');
  if (!hash || !/^[a-fA-F0-9]{64}$/.test(hash)) {
    throw new Error('Missing or malformed Telegram signature hash');
  }

  const dataCheckEntries: string[] = [];
  for (const [key, value] of params.entries()) {
    if (key !== 'hash') {
      dataCheckEntries.push(`${key}=${value}`);
    }
  }
  dataCheckEntries.sort((a, b) => a.localeCompare(b));
  const dataCheckString = dataCheckEntries.join('\n');

  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const computedHash = createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const providedBuf = Buffer.from(hash.toLowerCase(), 'utf8');
  const computedBuf = Buffer.from(computedHash.toLowerCase(), 'utf8');
  if (providedBuf.length !== computedBuf.length || !timingSafeEqual(providedBuf, computedBuf)) {
    throw new Error('Invalid Telegram initData signature');
  }

  const authDateRaw = params.get('auth_date');
  if (!authDateRaw || !/^\d+$/.test(authDateRaw)) {
    throw new Error('Missing or invalid auth_date');
  }
  const authDate = Number(authDateRaw);
  if (authDate > nowEpochSeconds + 300) {
    throw new Error('Telegram auth_date is in the future');
  }
  if (nowEpochSeconds - authDate > maxAgeSeconds) {
    throw new Error('Telegram initData has expired');
  }

  const userJson = params.get('user');
  if (!userJson) {
    throw new Error('Missing Telegram user payload');
  }

  let user: VerifiedTelegramUser;
  try {
    user = JSON.parse(userJson) as VerifiedTelegramUser;
  } catch {
    throw new Error('Malformed Telegram user JSON');
  }

  if (!user || typeof user.id !== 'number' || !Number.isInteger(user.id) || user.id <= 0) {
    throw new Error('Invalid Telegram user ID');
  }

  return {
    user: {
      id: user.id,
      first_name: String(user.first_name || 'Miner').slice(0, 128),
      last_name: user.last_name ? String(user.last_name).slice(0, 128) : undefined,
      username: user.username ? String(user.username).slice(0, 64) : undefined,
      photo_url: user.photo_url ? String(user.photo_url).slice(0, 512) : undefined,
      language_code: user.language_code ? String(user.language_code).slice(0, 16) : undefined,
    },
    authDate,
    startParam: params.get('start_param') || undefined,
    queryId: params.get('query_id') || undefined,
  };
}

/** Signs a test/valid Telegram initData payload (used by automated test suite). */
export function signTelegramInitData(
  fields: Record<string, string>,
  botToken: string,
): string {
  const entries = Object.entries(fields)
    .filter(([k]) => k !== 'hash')
    .sort(([a], [b]) => a.localeCompare(b));
  const dataCheckString = entries.map(([k, v]) => `${k}=${v}`).join('\n');
  const secretKey = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

  const params = new URLSearchParams();
  for (const [k, v] of entries) {
    params.set(k, v);
  }
  params.set('hash', hash);
  return params.toString();
}

export function sha256Hex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function generateTotpSecret(): string {
  const bytes = randomBytes(20);
  let output = '';
  let buffer = 0;
  let bitsLeft = 0;
  for (const byte of bytes) {
    buffer = (buffer << 8) | byte;
    bitsLeft += 8;
    while (bitsLeft >= 5) {
      output += BASE32_ALPHABET[(buffer >> (bitsLeft - 5)) & 31];
      bitsLeft -= 5;
    }
  }
  if (bitsLeft > 0) {
    output += BASE32_ALPHABET[(buffer << (5 - bitsLeft)) & 31];
  }
  return output;
}

function decodeBase32(input: string): Buffer {
  const clean = input.toUpperCase().replace(/=+$/, '').replace(/\s+/g, '');
  let buffer = 0;
  let bitsLeft = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error('Invalid base32 TOTP secret');
    buffer = (buffer << 5) | idx;
    bitsLeft += 5;
    if (bitsLeft >= 8) {
      bytes.push((buffer >> (bitsLeft - 8)) & 0xff);
      bitsLeft -= 8;
    }
  }
  return Buffer.from(bytes);
}

/** RFC 6238 TOTP verification (±1 30-second window). */
export function verifyTotp(secret: string, code: string, nowMs = Date.now()): boolean {
  if (!/^\d{6}$/.test(code)) return false;
  const key = decodeBase32(secret);
  const counter = Math.floor(nowMs / 1000 / 30);
  for (const offset of [-1, 0, 1]) {
    const step = counter + offset;
    const msg = Buffer.alloc(8);
    msg.writeBigUInt64BE(BigInt(step));
    const hmac = createHmac('sha1', key).update(msg).digest();
    const pos = hmac[hmac.length - 1] & 0x0f;
    const binary =
      ((hmac[pos] & 0x7f) << 24) |
      ((hmac[pos + 1] & 0xff) << 16) |
      ((hmac[pos + 2] & 0xff) << 8) |
      (hmac[pos + 3] & 0xff);
    const otp = String(binary % 1_000_000).padStart(6, '0');
    if (timingSafeEqual(Buffer.from(otp), Buffer.from(code))) {
      return true;
    }
  }
  return false;
}

export function generateReferralCode(telegramId: number): string {
  const suffix = new Decimal(telegramId).toHex().replace(/^0x/i, '').toUpperCase();
  return `REF_${suffix}`;
}
