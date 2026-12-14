import Redis from 'ioredis';
import { AuthThrottlerGuard } from '../src/core/auth/throttle/auth-throttler.guard';
import { RedisThrottlerStorage } from '../src/core/auth/throttle/redis-throttler.storage';

const tracker = (guard: AuthThrottlerGuard, req: object) =>
  (guard as unknown as { getTracker(r: object): Promise<string> }).getTracker(
    req,
  );

describe('AuthThrottlerGuard tracker', () => {
  const guard = Object.create(
    AuthThrottlerGuard.prototype,
  ) as AuthThrottlerGuard;
  it('keys by address and a hashed account, never the raw email', async () => {
    const a = await tracker(guard, {
      ip: '1.2.3.4',
      body: { email: 'Ann@Example.com' },
    });
    const b = await tracker(guard, {
      ip: '1.2.3.4',
      body: { email: 'ann@example.com' },
    });
    expect(a).toBe(b);
    expect(a).not.toContain('ann');
    expect(a.startsWith('1.2.3.4:')).toBe(true);
  });
  it('separates different accounts and different addresses', async () => {
    const base = { ip: '1.2.3.4', body: { email: 'a@x.co' } };
    expect(await tracker(guard, base)).not.toBe(
      await tracker(guard, { ...base, body: { email: 'b@x.co' } }),
    );
    expect(await tracker(guard, base)).not.toBe(
      await tracker(guard, { ...base, ip: '5.6.7.8' }),
    );
  });
  it('falls back to the address alone when there is no account field', async () => {
    expect(await tracker(guard, { ip: '9.9.9.9', body: {} })).toBe(
      '9.9.9.9:anonymous',
    );
  });
});

describe('RedisThrottlerStorage', () => {
  let redis: Redis;
  const name = `t${Date.now()}`;
  beforeAll(() => {
    redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6380', {
      lazyConnect: false,
      maxRetriesPerRequest: 1,
    });
  });
  afterAll(async () => {
    await redis.quit();
  });

  it('counts hits across instances sharing Redis and reports the limit', async () => {
    const a = new RedisThrottlerStorage(redis);
    const b = new RedisThrottlerStorage(redis);
    await a.increment('k1', 60000, 2, 0, name);
    await b.increment('k1', 60000, 2, 0, name);
    const third = await a.increment('k1', 60000, 2, 0, name);
    expect(third.totalHits).toBe(3);
    expect(third.timeToExpire).toBeGreaterThan(0);
  });
  it('blocks for the block duration once the limit is passed', async () => {
    const s = new RedisThrottlerStorage(redis);
    await s.increment('k2', 60000, 1, 5000, name);
    const over = await s.increment('k2', 60000, 1, 5000, name);
    expect(over.isBlocked).toBe(true);
    expect(over.timeToBlockExpire).toBeGreaterThan(0);
  });
  it('keeps counting in memory when Redis fails', async () => {
    const broken = {
      eval: () => Promise.reject(new Error('down')),
    } as unknown as Redis;
    const s = new RedisThrottlerStorage(broken);
    await s.increment('k3', 60000, 5, 0, name);
    expect((await s.increment('k3', 60000, 5, 0, name)).totalHits).toBe(2);
  });
});
