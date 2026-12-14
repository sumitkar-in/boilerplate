import { boundedKey, IDEMPOTENCY_KEY_MAX } from './idempotency-key';

describe('boundedKey', () => {
  it('leaves a key that fits unchanged', () => {
    const k = 'k'.repeat(IDEMPOTENCY_KEY_MAX);
    expect(boundedKey(k)).toBe(k);
  });
  it('fits a longer key into the column', () => {
    expect(boundedKey('x'.repeat(300))).toHaveLength(IDEMPOTENCY_KEY_MAX);
  });
  it('keeps long keys that differ only at the end apart, and is stable', () => {
    const head = 'a'.repeat(200);
    expect(boundedKey(`${head}1`)).not.toBe(boundedKey(`${head}2`));
    expect(boundedKey(`${head}1`)).toBe(boundedKey(`${head}1`));
  });
});
