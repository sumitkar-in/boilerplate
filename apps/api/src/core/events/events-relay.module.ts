import { InjectQueue, BullModule } from '@nestjs/bullmq';
import { Module, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Queue } from 'bullmq';
import { TenantSweepService } from '../scheduling/tenant-sweep.service';
import { EventsRelayProcessor } from './events-relay.processor';
import { OutboxRelayService } from './outbox-relay.service';
import { EVENTS_RELAY_QUEUE, EVENTS_RELAY_SWEEP_JOB } from './relay.types';

/** Register in worker.module.ts only; the API process is a pure publisher. */
@Module({
  imports: [BullModule.registerQueue({ name: EVENTS_RELAY_QUEUE })],
  providers: [TenantSweepService, OutboxRelayService, EventsRelayProcessor],
})
export class EventsRelayModule implements OnModuleInit {
  constructor(
    @InjectQueue(EVENTS_RELAY_QUEUE) private readonly queue: Queue,
    private readonly config: ConfigService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      'events-relay-sweep',
      { every: this.config.getOrThrow<number>('EVENTS_RELAY_SWEEP_MS') },
      { name: EVENTS_RELAY_SWEEP_JOB },
    );
  }
}
