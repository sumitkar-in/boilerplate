import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';

const ACCOUNT_HASH_CHARS = 16;

/**
 * Throttles sensitive authentication routes per client address and per account together, so one address cannot
 * try many accounts and many addresses cannot grind one account. The account part is hashed, never stored as an
 * email or token. `req.ip` is the real client address only when the API is told how many proxies sit in front of
 * it (TRUST_PROXY_HOPS); otherwise every client behind a proxy would share one counter.
 */
@Injectable()
export class AuthThrottlerGuard extends ThrottlerGuard {
  protected getTracker(req: Record<string, unknown>): Promise<string> {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const subject = [
      body.email,
      body.partialToken,
      body.refreshToken,
      body.token,
    ].find((v) => typeof v === 'string' && v.length > 0) as string | undefined;
    const account = subject
      ? createHash('sha256')
          .update(subject.toLowerCase())
          .digest('hex')
          .slice(0, ACCOUNT_HASH_CHARS)
      : 'anonymous';
    return Promise.resolve(`${String(req.ip)}:${account}`);
  }
}
