import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const KEY_BYTES = 32;
const IV_BYTES = 12;
const VERSION = 'v1';
const KEY_ENTRY = /^([A-Za-z0-9_-]+):([a-fA-F0-9]{64})$/;

/**
 * AES-256-GCM sealing for a secret stored in the database (an SMTP password, for example). Keys come from one
 * environment variable as `id:64-hex` entries, comma separated. The first key writes; every key can read, which is how
 * a key is rotated. The `context` (a tenant id) is authenticated with the data, so a sealed value copied to another
 * tenant's row will not open.
 */
export class SecretCipher {
  private readonly keys: Map<string, Buffer>;

  constructor(
    private readonly purpose: string,
    config: string,
    /** Secrets of other purposes that this purpose must never share a key with. */
    forbidden: readonly (string | undefined)[] = [],
  ) {
    this.keys = new Map();
    for (const entry of config.split(',').filter(Boolean)) {
      const match = KEY_ENTRY.exec(entry.trim());
      if (!match || this.keys.has(match[1]) || forbidden.includes(match[2]))
        throw new Error(
          `Set the ${purpose} keys to unique key-id:64-hex-key entries that no other purpose uses`,
        );
      this.keys.set(match[1], Buffer.from(match[2], 'hex'));
    }
  }

  get configured(): boolean {
    return this.keys.size > 0;
  }

  seal(context: string, secret: string): string {
    const first = [...this.keys][0];
    if (!first) throw new Error(`No ${this.purpose} key is configured`);
    const [id, key] = first;
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(this.aad(id, context));
    const body = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
    return [
      VERSION,
      id,
      ...[iv, body, cipher.getAuthTag()].map((x) => x.toString('base64url')),
    ].join('.');
  }

  open(context: string, sealed: string): string {
    const [version, id, iv, body, tag] = sealed.split('.');
    const key = this.keys.get(id ?? '');
    if (version !== VERSION || !key || !iv || !body || !tag)
      throw new Error(`The stored ${this.purpose} secret cannot be read`);
    const decipher = createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(iv, 'base64url'),
    );
    decipher.setAAD(this.aad(id, context));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([
      decipher.update(Buffer.from(body, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }

  private aad(id: string, context: string): Buffer {
    return Buffer.from(`${this.purpose}:${VERSION}:${id}:${context}`);
  }
}

export { KEY_BYTES };
