import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { NumberingModule } from '../../core/numbering';
import { OrgModule } from '../../core/org';
import { EmployeesModule } from '../employees';
import { PeopleCsvService } from './people-csv.service';
import { PEOPLE_CSV_QUEUE } from './jobs/people-csv.types';
import { PeopleSettingsService } from './people-settings.service';
import { PeopleController } from './people.controller';
import { IdentifiersService } from './identifiers.service';
import { DocumentsController } from './documents.controller';
import { DocumentsService } from './documents.service';
import { MastersController } from './masters.controller';
import { MastersService } from './masters.service';
import { PersonalController } from './personal.controller';
import { PersonalService } from './personal.service';
import { PiiService } from './pii.service';
import { ProfilesService } from './profiles.service';
import { RosterService } from './roster.service';
import { RulesService } from './rules.service';

@Module({
  // The CSV consumer (jobs/people-csv.processor.ts) is registered by WorkerModule; the API only enqueues.
  imports: [
    EmployeesModule,
    OrgModule,
    NumberingModule,
    BullModule.registerQueue({ name: PEOPLE_CSV_QUEUE }),
  ],
  controllers: [
    PeopleController,
    MastersController,
    PersonalController,
    DocumentsController,
  ],
  providers: [
    PeopleSettingsService,
    PeopleCsvService,
    RulesService,
    ProfilesService,
    IdentifiersService,
    PiiService,
    MastersService,
    PersonalService,
    DocumentsService,
    RosterService,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
  // Payroll and other modules read HR data through these services, never the entities.
  exports: [ProfilesService, IdentifiersService, RosterService],
})
export class PeopleModule {}
