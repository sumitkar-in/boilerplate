import { Module } from '@nestjs/common';
import { TenantsModule } from '../../core/tenants/tenants.module';
import { AnnouncementsController } from './announcements.controller';
import { AnnouncementsService } from './announcements.service';
import { EmployeesModule } from '../employees';
import { PeopleModule } from '../people';
import {
  GrievanceController,
  RequestQueueController,
  SlaController,
} from './queue.controller';
import { SlaService } from './sla.service';
import { HelpdeskSelfController } from './self.controller';
import { TicketsService } from './tickets.service';

@Module({
  imports: [TenantsModule, EmployeesModule, PeopleModule],
  controllers: [
    HelpdeskSelfController,
    RequestQueueController,
    GrievanceController,
    SlaController,
    AnnouncementsController,
  ],
  providers: [
    TicketsService,
    SlaService,
    AnnouncementsService,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
})
export class HelpdeskModule {}
