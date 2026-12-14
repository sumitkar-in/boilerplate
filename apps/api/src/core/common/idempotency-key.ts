import { createHash } from 'node:crypto';

/** Width of the idempotency key columns (varchar(128)) that voucher sources and domain events share. */
export const IDEMPOTENCY_KEY_MAX = 128;

const DIGEST_CHARS = 16;
const SEPARATOR = '~';

/**
 * A key that fits the column. A key already short enough is returned unchanged, so a replay of a key issued before
 * this existed still finds its original; a longer one keeps its head and gets a digest of the whole, so two long
 * keys that differ only at the end stay different.
 */
export function boundedKey(key: string, max = IDEMPOTENCY_KEY_MAX): string {
  if (key.length <= max) return key;
  const digest = createHash('sha256')
    .update(key)
    .digest('hex')
    .slice(0, DIGEST_CHARS);
  return `${key.slice(0, max - DIGEST_CHARS - SEPARATOR.length)}${SEPARATOR}${digest}`;
}
