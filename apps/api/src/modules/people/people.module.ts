import { ExitsController } from './exits.controller';
import { ExitsService } from './exits.service';
import { OrganisationController } from './organisation.controller';
import { OrgViewsService } from './org-views.service';
import { TeamsService } from './teams.service';
import { PeopleScope } from './branch-scope';
import { AccountingModule } from '../accounting';
import {
  DocumentSharingController,
  MyProfileController,
} from './my-profile.controller';
import { MyProfileService } from './my-profile.service';
import { BankApprovalOutcome } from './bank-approval-outcome';
import { BankChangesService } from './bank-changes.service';
import { JOB_CHANGES_QUEUE } from './cron/job-changes.cron';
import { JobChangesController } from './job-changes.controller';
import { JobChangesService } from './job-changes.service';
import { PlacementHistory } from './placement-history';
import { SuspensionsService } from './suspensions.service';
import { BackgroundController } from './background.controller';
import { BackgroundService } from './background.service';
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
import { SelfController } from './self.controller';
import { UserLinksService } from './user-links.service';
import { PeopleApprovers } from './people.approvers';
import { PeopleGuards } from './people.guards';
import { TenantsModule } from '../../core/tenants/tenants.module';
import { ProfilesService } from './profiles.service';
import { RosterService } from './roster.service';
import { RulesService } from './rules.service';

@Module({
  // The CSV consumer (jobs/people-csv.processor.ts) is registered by WorkerModule; the API only enqueues.
  imports: [
    AccountingModule,
    EmployeesModule,
    TenantsModule,
    OrgModule,
    NumberingModule,
    BullModule.registerQueue(
      { name: PEOPLE_CSV_QUEUE },
      { name: JOB_CHANGES_QUEUE },
    ),
  ],
  controllers: [
    ExitsController,
    MyProfileController,
    DocumentSharingController,
    PeopleController,
    MastersController,
    PersonalController,
    DocumentsController,
    SelfController,
    BackgroundController,
    JobChangesController,
    OrganisationController,
  ],
  providers: [
    ExitsService,
    MyProfileService,
    PeopleSettingsService,
    PeopleCsvService,
    RulesService,
    ProfilesService,
    IdentifiersService,
    PiiService,
    MastersService,
    PersonalService,
    DocumentsService,
    UserLinksService,
    BackgroundService,
    JobChangesService,
    SuspensionsService,
    PlacementHistory,
    PeopleScope,
    OrgViewsService,
    TeamsService,
    BankChangesService,
    BankApprovalOutcome,
    PeopleGuards,
    PeopleApprovers,
    RosterService,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
  // Payroll and other modules read HR data through these services, never the entities.
  exports: [
    ExitsService,
    PeopleScope,
    DocumentsService,
    PersonalService,
    ProfilesService,
    IdentifiersService,
    RosterService,
    UserLinksService,
    // For the worker's daily sweep.
    JobChangesService,
  ],
})
export class PeopleModule {}
