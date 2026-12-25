import { Test } from '@nestjs/testing';
import { WorkerModule } from '../src/worker.module';

/** The API tests never load the worker, so a provider it cannot resolve would otherwise only show on deploy. */
describe('Worker boot (e2e)', () => {
  it('resolves every provider', async () => {
    const module = await Test.createTestingModule({
      imports: [WorkerModule],
    }).compile();
    const app = module.createNestApplication();
    await app.init();
    await app.close();
  }, 60_000);
});
