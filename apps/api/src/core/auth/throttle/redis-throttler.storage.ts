import type { ThrottlerStorage } from '@nestjs/throttler';
import type { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import { ThrottlerStorageService } from '@nestjs/throttler';
import type Redis from 'ioredis';

const KEY_PREFIX = 'throttle:';
const BLOCK_SUFFIX = ':blocked';

/**
 * Counts hits in one atomic step: increments, starts the window on the first hit, and (when a block duration is set)
 * opens a block once the limit is passed. Returns [hits, windowMsLeft, blocked, blockMsLeft].
 */
const SCRIPT = `
local blockKey = KEYS[2]
local blockedFor = redis.call('PTTL', blockKey)
if blockedFor > 0 then
  return {tonumber(redis.call('GET', KEYS[1]) or '0'), redis.call('PTTL', KEYS[1]), 1, blockedFor}
end
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local windowLeft = redis.call('PTTL', KEYS[1])
if hits > tonumber(ARGV[2]) and tonumber(ARGV[3]) > 0 then
  redis.call('SET', blockKey, '1', 'PX', ARGV[3])
  return {hits, windowLeft, 1, tonumber(ARGV[3])}
end
return {hits, windowLeft, 0, 0}
`;

/**
 * Shared throttling counters in Redis, so the limit holds across API instances and restarts. If Redis cannot be
 * reached the counters fall back to this process's memory: login stays protected per instance instead of failing
 * closed for everyone.
 */
export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly local = new ThrottlerStorageService();

  constructor(private readonly redis: Redis) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string,
  ): Promise<ThrottlerStorageRecord> {
    const redisKey = `${KEY_PREFIX}${throttlerName}:${key}`;
    try {
      const [hits, windowLeft, blocked, blockLeft] = (await this.redis.eval(
        SCRIPT,
        2,
        redisKey,
        redisKey + BLOCK_SUFFIX,
        ttl,
        limit,
        blockDuration,
      )) as [number, number, number, number];
      return {
        totalHits: hits,
        timeToExpire: Math.ceil(Math.max(windowLeft, 0) / 1000),
        isBlocked: blocked === 1,
        timeToBlockExpire: Math.ceil(blockLeft / 1000),
      };
    } catch {
      return this.local.increment(
        key,
        ttl,
        limit,
        blockDuration,
        throttlerName,
      );
    }
  }
}
