import { Module } from '@nestjs/common';
import { OrgModule } from '../../core/org';
import { AccountingModule } from '../accounting';
import { TenantsModule } from '../../core/tenants/tenants.module';
import { EmployeesModule } from '../employees';
import { PeopleModule } from '../people';
import { AccountsService } from './accounts.service';
import { LoanApprovalService } from './approval.service';
import { LoanReportsService } from './reports.service';
import { LifecycleService } from './lifecycle.service';
import { LoansSettingsService } from './loans-settings.service';
import { ProductsService } from './products.service';

/**
 * The loan services without the HTTP controller or the accrual cron, so other modules (payroll) and the worker can
 * use loans without starting a second copy of the cron. Other modules read loans through these services only.
 */
@Module({
  imports: [
    AccountingModule,
    EmployeesModule,
    OrgModule,
    PeopleModule,
    TenantsModule,
  ],
  providers: [
    ProductsService,
    AccountsService,
    LoansSettingsService,
    LifecycleService,
    LoanApprovalService,
    LoanReportsService,
  ],
  exports: [
    ProductsService,
    AccountsService,
    LoansSettingsService,
    LifecycleService,
    LoanApprovalService,
    LoanReportsService,
  ],
})
export class LoansCoreModule {}
