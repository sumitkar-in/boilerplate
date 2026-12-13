import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { AccountsController } from './accounts.controller';
import { AccountsService } from './accounts.service';
import { ActivitiesController } from './activities.controller';
import { ActivitiesService } from './activities.service';
import { ContactsController } from './contacts.controller';
import { ContactsService } from './contacts.service';
import { CrmCsvController } from './crm-csv.controller';
import { CrmCsvService } from './crm-csv.service';
import { CrmService } from './crm.service';
import { DealsController } from './deals.controller';
import { DealsService } from './deals.service';
import { CRM_CSV_QUEUE } from './jobs/crm-csv.types';
import { LeadsController } from './leads.controller';
import { LeadsService } from './leads.service';
import { NotesController } from './notes.controller';
import { NotesService } from './notes.service';
import { PipelinesController } from './pipelines.controller';
import { PipelinesService } from './pipelines.service';
import { StagesController } from './stages.controller';
import { StagesService } from './stages.service';

// The CSV consumer (jobs/crm-csv.processor.ts) is registered by WorkerModule; the API only enqueues.
@Module({
  imports: [BullModule.registerQueue({ name: CRM_CSV_QUEUE })],
  controllers: [
    CrmCsvController,
    AccountsController,
    ContactsController,
    PipelinesController,
    StagesController,
    LeadsController,
    DealsController,
    ActivitiesController,
    NotesController,
  ],
  providers: [
    AccountsService,
    ContactsService,
    PipelinesService,
    StagesService,
    LeadsService,
    DealsService,
    ActivitiesService,
    NotesService,
    CrmCsvService,
    CrmService,
  ],
  // Other modules reach CRM only through CrmService (see index.ts).
  exports: [
    CrmService,
    AccountsService,
    LeadsService,
    DealsService,
    ContactsService,
    ActivitiesService,
    NotesService,
    PipelinesService,
    StagesService,
  ],
})
export class CrmModule {}
