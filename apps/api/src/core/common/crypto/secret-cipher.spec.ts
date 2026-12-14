import { randomBytes } from 'node:crypto';
import { SecretCipher } from './secret-cipher';

const key = () => randomBytes(32).toString('hex');

describe('SecretCipher', () => {
  it('seals and opens a secret for the same context', () => {
    const c = new SecretCipher('smtp', `k1:${key()}`);
    const sealed = c.seal('tenant-a', 'p@ss');
    expect(sealed).not.toContain('p@ss');
    expect(c.open('tenant-a', sealed)).toBe('p@ss');
  });
  it('refuses a value moved to another context', () => {
    const c = new SecretCipher('smtp', `k1:${key()}`);
    expect(() => c.open('tenant-b', c.seal('tenant-a', 'x'))).toThrow();
  });
  it('reads old values after rotation and writes with the new first key', () => {
    const [a, b] = [key(), key()];
    const old = new SecretCipher('smtp', `k1:${a}`).seal('t', 'x');
    const rotated = new SecretCipher('smtp', `k2:${b},k1:${a}`);
    expect(rotated.open('t', old)).toBe('x');
    expect(rotated.seal('t', 'x').split('.')[1]).toBe('k2');
  });
  it('rejects malformed, duplicate and shared keys', () => {
    const k = key();
    expect(() => new SecretCipher('smtp', 'nope')).toThrow();
    expect(() => new SecretCipher('smtp', `a:${k},a:${key()}`)).toThrow();
    expect(() => new SecretCipher('smtp', `a:${k}`, [k])).toThrow();
  });
  it('reports when no key is set and refuses to seal', () => {
    const c = new SecretCipher('smtp', '');
    expect(c.configured).toBe(false);
    expect(() => c.seal('t', 'x')).toThrow();
  });
});
