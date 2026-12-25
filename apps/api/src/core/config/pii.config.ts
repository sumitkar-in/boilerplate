import { registerAs } from '@nestjs/config';

const testKey = (byte: string) =>
  process.env.NODE_ENV === 'test' ? byte.repeat(32) : '';

/** Keys for personal data sealed in the database. Unset outside tests means such values cannot be written. */
export const piiConfig = registerAs('pii', () => ({
  /** `id:64-hex` entries, comma separated; the first key writes, every key reads. */
  secretKeys:
    process.env.HR_PII_KEYS ?? (testKey('cd') ? `test:${testKey('cd')}` : ''),
  /** 64 hex characters. Finds duplicates without opening values; changing it loses that matching. */
  indexKey: process.env.HR_PII_INDEX_KEY ?? testKey('ef'),
}));
