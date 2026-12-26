import { PayrollPostingSource } from './payroll-posting-source';
import { WeeklyPayController } from './weekly-pay.controller';
import { WeeklyPayService } from './weekly-pay.service';
import { CommissionService } from './commission.service';
import { RetailModule } from '../retail';
import { PayrollCompaniesService } from './companies.service';
import { BonusService } from './bonus.service';
import { ClaimsController } from './claims.controller';
import { ClaimPolicyService } from './claim-policy.service';
import { ComplianceService } from './compliance.service';
import { ClaimsService } from './claims.service';
import { AttendanceReopenGuard } from './attendance-reopen.guard';
import { PerquisitesService } from './perquisites.service';
import { StatementService } from './statement.service';
import { StatementsController } from './statements.controller';
import { TdsReturnController } from './tds-return.controller';
import { TdsReturnService } from './tds-return.service';
import { PayslipNoticeService } from './payslip-notice.service';
import { ProofsService } from './proofs.service';
import { NotificationsModule } from '../notifications';
import { PayslipNoticeHandler } from './payslip-notice.handler';
import { TenantsModule } from '../../core/tenants/tenants.module';
import { DeclarationsController } from './declarations.controller';
import { DeclarationsService } from './declarations.service';
import { EcrService } from './ecr.service';
import { EsiReturnService } from './esi-return.service';
import { ConfigModule } from '@nestjs/config';
import { pdfConfig } from '../../core/config/pdf.config';
import { PayslipPages } from './prints/payslip-pages';
import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { AccountingModule } from '../accounting';
import { EmployeesModule } from '../employees';
import { LoansCoreModule } from '../loans';
import { PeopleModule } from '../people';
import { LeaveModule } from '../leave';
import { AttendanceModule } from '../attendance';
import { PAYROLL_CSV_QUEUE } from './jobs/payroll-csv.types';
import { PayrollCsvService } from './payroll-csv.service';
import { AdjustmentsService } from './adjustments.service';
import { ComponentsService } from './components.service';
import { PayrollController } from './payroll.controller';
import { PayrollSettingsService } from './payroll-settings.service';
import { PayrollRulesService } from './rules.service';
import { HoldsService } from './holds.service';
import { PaymentsService } from './payments.service';
import { WeeklyDocumentsService } from './weekly-documents.service';
import { RecalculationService } from './recalculation.service';
import { RunsService } from './runs.service';
import { SlipService } from './slip.service';
import { StructuresService } from './structures.service';

@Module({
  imports: [
    ConfigModule.forFeature(pdfConfig),
    TenantsModule,
    AccountingModule,
    EmployeesModule,
    LoansCoreModule,
    PeopleModule,
    LeaveModule,
    AttendanceModule,
    RetailModule,
    NotificationsModule,
    BullModule.registerQueue({ name: PAYROLL_CSV_QUEUE }),
  ],
  controllers: [
    PayrollController,
    DeclarationsController,
    TdsReturnController,
    StatementsController,
    ClaimsController,
    WeeklyPayController,
  ],
  providers: [
    PayrollPostingSource,
    PayslipPages,
    AttendanceReopenGuard,
    DeclarationsService,
    PerquisitesService,
    StatementService,
    TdsReturnService,
    ProofsService,
    PayslipNoticeHandler,
    PayslipNoticeService,
    EcrService,
    EsiReturnService,
    PayrollSettingsService,
    PayrollRulesService,
    ComponentsService,
    StructuresService,
    AdjustmentsService,
    ClaimsService,
    ClaimPolicyService,
    ComplianceService,
    BonusService,
    CommissionService,
    WeeklyPayService,
    PayrollCompaniesService,
    RunsService,
    HoldsService,
    PaymentsService,
    WeeklyDocumentsService,
    RecalculationService,
    SlipService,
    PayrollCsvService,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
  // Other modules read payroll through these services, never by importing entities/.
  exports: [
    ComplianceService,
    TdsReturnService,
    PayslipNoticeService,
    EcrService,
    EsiReturnService,
    RunsService,
    PaymentsService,
    WeeklyDocumentsService,
    StructuresService,
  ],
})
export class PayrollModule {}
