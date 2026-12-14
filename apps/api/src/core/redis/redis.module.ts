import { Global, Inject, Module, OnModuleDestroy } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import type { ConnectionOptions } from 'bullmq';
import Redis from 'ioredis';
import { CacheService } from '../cache/cache.service';
import { redisConfig, type RedisConfig } from '../config';
import { REDIS_CLIENT, redisClientProvider } from './redis.providers';
import { redisConnectionOptions } from './redis-options';

@Global()
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [redisConfig.KEY],
      useFactory: (redis: RedisConfig) => ({
        connection: redisConnectionOptions(redis.url) as ConnectionOptions,
      }),
    }),
  ],
  providers: [redisClientProvider, CacheService],
  exports: [REDIS_CLIENT, CacheService, BullModule],
})
export class RedisModule implements OnModuleDestroy {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  onModuleDestroy(): void {
    this.redis.disconnect();
  }
}
