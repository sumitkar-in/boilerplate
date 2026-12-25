import {
  Inject,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { createHmac } from 'node:crypto';
import { SecretCipher } from '../../core/common/crypto/secret-cipher';
import { piiConfig } from '../../core/config/pii.config';

const PURPOSE = 'HR PII';
const SEALED = /^v1\.[A-Za-z0-9_-]+\./;
const INDEX_KEY = /^[a-fA-F0-9]{64}$/;

export type PiiScope = { tenantId: string; employeeId: string; kind: string };

/** Seals identifier values. The tenant, employee and kind are authenticated, so a copied value will not open. */
@Injectable()
export class PiiService {
  private readonly cipher: SecretCipher;

  constructor(
    @Inject(piiConfig.KEY)
    private readonly pii: ConfigType<typeof piiConfig>,
  ) {
    this.cipher = new SecretCipher(PURPOSE, pii.secretKeys, [
      process.env.JWT_SECRET,
      process.env.AI_SIGNING_KEY,
      pii.indexKey || undefined,
    ]);
  }

  seal(scope: PiiScope, value: string): string {
    this.assertConfigured();
    return this.cipher.seal(context(scope), value);
  }

  /** Values written before encryption are still plain text and are returned as they are. */
  open(scope: PiiScope, stored: string): string {
    return isSealed(stored) ? this.cipher.open(context(scope), stored) : stored;
  }

  /** The same value gives the same index within a tenant and kind, and nothing else can be read from it. */
  index(tenantId: string, kind: string, value: string): string {
    this.assertConfigured();
    return createHmac('sha256', Buffer.from(this.pii.indexKey, 'hex'))
      .update(`${tenantId}:${kind}:${value}`)
      .digest('hex');
  }

  private assertConfigured() {
    if (!this.cipher.configured || !INDEX_KEY.test(this.pii.indexKey)) {
      throw new ServiceUnavailableException(
        'Set HR_PII_KEYS and HR_PII_INDEX_KEY before storing identifiers',
      );
    }
  }
}

export function isSealed(stored: string): boolean {
  return SEALED.test(stored);
}

function context({ tenantId, employeeId, kind }: PiiScope) {
  return `${tenantId}:${employeeId}:${kind}`;
}
