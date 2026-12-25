import { createHash, randomBytes } from 'node:crypto';

/** Marks a bearer token as an API key rather than a session token. */
export const API_KEY_PREFIX = 'bk_';
const SECRET_BYTES = 32;
/** How much of a key is kept readable, to tell keys apart in the list. */
const SHOWN_CHARS = 10;

export const hashApiKey = (key: string) =>
  createHash('sha256').update(key).digest('hex');

export function newApiKey() {
  const key = API_KEY_PREFIX + randomBytes(SECRET_BYTES).toString('base64url');
  return { key, hash: hashApiKey(key), prefix: key.slice(0, SHOWN_CHARS) };
}
