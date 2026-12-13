import { Global, Module } from '@nestjs/common';
import { EventRegistry } from './event-registry.service';
import { EventsService } from './events.service';

/** Publisher + handler registry. Imported by both the API and the worker; the relay lives in EventsRelayModule. */
@Global()
@Module({
  providers: [EventRegistry, EventsService],
  exports: [EventRegistry, EventsService],
})
export class EventsModule {}
