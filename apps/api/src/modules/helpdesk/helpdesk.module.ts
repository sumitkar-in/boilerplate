import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees';
import { PeopleModule } from '../people';
import {
  GrievanceController,
  RequestQueueController,
} from './queue.controller';
import { HelpdeskSelfController } from './self.controller';
import { TicketsService } from './tickets.service';

@Module({
  imports: [EmployeesModule, PeopleModule],
  controllers: [
    HelpdeskSelfController,
    RequestQueueController,
    GrievanceController,
  ],
  providers: [
    TicketsService,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
})
export class HelpdeskModule {}
