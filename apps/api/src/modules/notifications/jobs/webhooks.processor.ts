import { Processor, WorkerHost } from '@nestjs/bullmq';
import type { Job } from 'bullmq';
import { WebhooksService } from '../webhooks.service';
import { WEBHOOK_QUEUE, type WebhookJob } from './webhooks.types';

/** Worker-only consumer. A throw makes BullMQ try again after its backoff. */
@Processor(WEBHOOK_QUEUE, { concurrency: 5 })
export class WebhooksProcessor extends WorkerHost {
  constructor(private readonly webhooks: WebhooksService) {
    super();
  }

  async process(job: Job<WebhookJob>) {
    const last = job.attemptsMade + 1 >= (job.opts.attempts ?? 1);
    await this.webhooks.deliver(job.data.tenant, job.data.deliveryId, last);
  }
}
