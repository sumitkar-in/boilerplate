import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { TenantSweepService } from '../scheduling/tenant-sweep.service';
import { OutboxRelayService } from './outbox-relay.service';
import {
  EVENTS_RELAY_DRAIN_JOB,
  EVENTS_RELAY_QUEUE,
  EVENTS_RELAY_SWEEP_JOB,
  relayJobId,
  type EventsRelayDrainJobData,
} from './relay.types';

/** Worker-only. `sweep` fans out one `drain` job per active tenant; `drain` runs the relay for it. */
@Processor(EVENTS_RELAY_QUEUE)
export class EventsRelayProcessor extends WorkerHost {
  private readonly logger = new Logger(EventsRelayProcessor.name);

  constructor(
    @InjectQueue(EVENTS_RELAY_QUEUE) private readonly queue: Queue,
    private readonly tenants: TenantSweepService,
    private readonly relay: OutboxRelayService,
  ) {
    super();
  }

  async process(job: Job<EventsRelayDrainJobData | undefined>): Promise<void> {
    if (job.name === EVENTS_RELAY_SWEEP_JOB) {
      for (const t of await this.tenants.getActiveTenants()) {
        await this.queue.add(
          EVENTS_RELAY_DRAIN_JOB,
          {
            tenantId: t.id,
            schemaName: t.schemaName,
          } satisfies EventsRelayDrainJobData,
          {
            jobId: relayJobId(t.id),
            removeOnComplete: true,
            removeOnFail: true,
          },
        );
      }
      return;
    }
    if (job.name === EVENTS_RELAY_DRAIN_JOB && job.data) {
      const n = await this.relay.drainTenant({
        id: job.data.tenantId,
        schemaName: job.data.schemaName,
      });
      if (n > 0)
        this.logger.log(
          `relayed ${n} event(s) for tenant ${job.data.tenantId}`,
        );
    }
  }
}
