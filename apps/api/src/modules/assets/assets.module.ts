import { AssetsPostingSource } from './assets-posting-source';
import { AssetEventsService } from './asset-events.service';
import { PeopleModule } from '../people';
import { MyAssetsController } from './my-assets.controller';
import { MyAssetsService } from './my-assets.service';
import { Module } from '@nestjs/common';
import { ApprovalsModule } from '../../core/approvals';
import { OrgModule } from '../../core/org';
import { AccountingModule } from '../accounting';
import { EmployeesModule } from '../employees';
import { AssetsReportsService } from './assets-reports.service';
import { AssetsSettingsService } from './assets-settings.service';
import { AssetsController } from './assets.controller';
import { AssetsService } from './assets.service';
import { AttachmentsService } from './attachments.service';
import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';
import { DepreciationService } from './depreciation.service';
import { DisposalsService } from './disposals.service';
import { SubCategoriesController } from './sub-categories.controller';
import { SubCategoriesService } from './sub-categories.service';
import { ZonesController } from './zones.controller';
import { ZonesService } from './zones.service';

@Module({
  imports: [
    AccountingModule,
    ApprovalsModule,
    OrgModule,
    EmployeesModule,
    PeopleModule,
  ],
  controllers: [
    CategoriesController,
    SubCategoriesController,
    ZonesController,
    MyAssetsController,
    AssetsController,
  ],
  providers: [
    AssetsPostingSource,
    CategoriesService,
    SubCategoriesService,
    ZonesService,
    AssetsService,
    AttachmentsService,
    AssetsSettingsService,
    AssetsReportsService,
    DepreciationService,
    DisposalsService,
    AssetEventsService,
    MyAssetsService,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
  // Other modules access this module's data through AssetsService —
  // never by importing entities/ directly. See: skills/nestjs-module/SKILL.md
  exports: [AssetsService],
})
export class AssetsModule {}
