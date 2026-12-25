import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const KEY_BYTES = 32;
const IV_BYTES = 12;
const testKey = randomBytes(KEY_BYTES).toString('hex');

/** The hex of every MFA key, so that another purpose can refuse to share one. */
export function mfaKeyMaterial(): string[] {
  return (process.env.MFA_KEYS ?? '')
    .split(',')
    .map((e) => e.split(':')[1])
    .filter(Boolean);
}

// First key writes, remaining keys are read-only during rotation.
export function mfaKeys() {
  const config =
    process.env.MFA_KEYS ||
    (process.env.NODE_ENV === 'test' ? 'test:' + testKey : '');
  const keys = new Map<string, Buffer>();
  for (const entry of config.split(',')) {
    const match = /^([A-Za-z0-9_-]+):([a-fA-F0-9]{64})$/.exec(entry);
    if (
      !match ||
      keys.has(match[1]) ||
      match[2] === process.env.AI_SIGNING_KEY ||
      match[2] === process.env.JWT_SECRET
    )
      throw new Error('Set MFA_KEYS to unique key-id:64-hex-key entries');
    keys.set(match[1], Buffer.from(match[2], 'hex'));
  }
  return keys;
}

export class SeedCipher {
  constructor(private readonly keys = mfaKeys()) {}

  seal(userId: string, secret: string) {
    const [id, key] = [...this.keys][0];
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(Buffer.from('mfa:v1:' + id + ':' + userId));
    const body = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
    return [
      'v1',
      id,
      ...[iv, body, cipher.getAuthTag()].map((x) => x.toString('base64url')),
    ].join('.');
  }

  open(userId: string, value: string) {
    const [version, id, nonce, body, tag, ...extra] = value.split('.');
    const key = this.keys.get(id);
    if (!key || version !== 'v1' || !tag || extra.length)
      throw new Error('Invalid MFA envelope or unavailable key');
    const decipher = createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(nonce, 'base64url'),
      { authTagLength: 16 },
    );
    decipher.setAAD(Buffer.from('mfa:v1:' + id + ':' + userId));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return decipher.update(body, 'base64url', 'utf8') + decipher.final('utf8');
  }

  get prefix() {
    return 'v1.' + [...this.keys.keys()][0] + '.';
  }
}
