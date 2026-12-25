import { LegalEntitiesController } from './legal-entities.controller';
import { LegalEntitiesService } from './legal-entities.service';
import { Global, Module } from '@nestjs/common';
import { AuditLogService } from '../common/audit-log.service';
import { BranchAccessController } from './branch-access.controller';
import { BranchAccessService } from './branch-access.service';
import { BranchesController } from './branches.controller';
import { BranchesService } from './branches.service';
import { CompanyProfileController } from './company-profile.controller';
import { CompanyProfileService } from './company-profile.service';

/**
 * Core organisation structure (ADR 0089, 0092). Global, so feature modules inject `BranchesService` and
 * `BranchAccessService` without importing this.
 */
@Global()
@Module({
  controllers: [
    BranchesController,
    BranchAccessController,
    CompanyProfileController,
    LegalEntitiesController,
  ],
  providers: [
    BranchesService,
    BranchAccessService,
    CompanyProfileService,
    LegalEntitiesService,
    AuditLogService,
  ],
  exports: [
    BranchesService,
    BranchAccessService,
    CompanyProfileService,
    LegalEntitiesService,
  ],
})
export class OrgModule {}
