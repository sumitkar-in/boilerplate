import { Test } from '@nestjs/testing';
import { WorkerModule } from '../src/worker.module';

/** The API tests never load the worker, so a provider it cannot resolve would otherwise only show on deploy. */
describe('Worker boot (e2e)', () => {
  it('resolves every provider', async () => {
    // Its own Redis database, so it starts no jobs that earlier suites queued: those can take minutes to drain.
    const redis = new URL(process.env.REDIS_URL ?? 'redis://localhost:6379');
    redis.pathname = '/15';
    process.env.REDIS_URL = redis.toString();
    const module = await Test.createTestingModule({
      imports: [WorkerModule],
    }).compile();
    const app = module.createNestApplication();
    await app.init();
    await app.close();
  }, 60_000);
});
