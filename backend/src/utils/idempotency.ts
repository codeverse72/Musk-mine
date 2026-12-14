import { sha256Hex } from './crypto.js';

export function hashRequestPayload(payload: unknown): string {
  return sha256Hex(JSON.stringify(payload ?? {}));
}
