import { Module } from '@nestjs/common';
import { OrgModule } from '../../core/org';
import { AccountingModule } from '../accounting';
import { AssetsReportsService } from './assets-reports.service';
import { AssetsSettingsService } from './assets-settings.service';
import { AssetsController } from './assets.controller';
import { AssetsService } from './assets.service';
import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';
import { DepreciationService } from './depreciation.service';
import { DisposalsService } from './disposals.service';

@Module({
  imports: [AccountingModule, OrgModule],
  controllers: [CategoriesController, AssetsController],
  providers: [
    CategoriesService,
    AssetsService,
    AssetsSettingsService,
    AssetsReportsService,
    DepreciationService,
    DisposalsService,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
  // Other modules access this module's data through AssetsService —
  // never by importing entities/ directly. See: skills/nestjs-module/SKILL.md
  exports: [AssetsService],
})
export class AssetsModule {}
