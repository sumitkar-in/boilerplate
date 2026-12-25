import { BullModule } from '@nestjs/bullmq';
import { LEAVE_CSV_QUEUE } from './jobs/leave-csv.types';
import { LeaveCsvService } from './leave-csv.service';
import { HolidayClaimsService } from './holiday-claims.service';
import { Module } from '@nestjs/common';
import { EmployeesModule } from '../employees';
import { PeopleModule } from '../people';
import { TenantsModule } from '../../core/tenants/tenants.module';
import { LeaveApprovalOutcome } from './approval-outcome';
import { LeaveGuards } from './leave.guards';
import { LeaveAdminController } from './leave-admin.controller';
import { LeaveSelfController } from './leave-self.controller';
import { LeaveRequestsService } from './requests.service';
import { LeaveSetupService } from './setup.service';
import { LeaveAccrualController } from './accrual.controller';
import { LeaveAccrualService } from './accrual.service';
import { LeavePoliciesService } from './policies.service';

import { CompOffService } from './comp-off.service';
import { LeaveOverviewController } from './overview.controller';
import { LeaveOverviewService } from './overview.service';

import { UnpaidLeaveService } from './unpaid.service';

import { PeriodLockRegistry } from './period-lock.registry';
import { DayOffRegistry } from './day-off.registry';
import { LeaveCalendarService } from './calendar.service';

@Module({
  imports: [
    EmployeesModule,
    PeopleModule,
    TenantsModule,
    BullModule.registerQueue({ name: LEAVE_CSV_QUEUE }),
  ],
  controllers: [
    LeaveAdminController,
    LeaveSelfController,
    LeaveAccrualController,
    LeaveOverviewController,
  ],
  // The accrual job itself (cron/) is registered by WorkerModule, never in the API process.
  providers: [
    LeaveApprovalOutcome,
    LeaveGuards,
    LeaveSetupService,
    LeaveRequestsService,
    LeavePoliciesService,
    LeaveAccrualService,
    LeaveOverviewService,
    CompOffService,
    LeaveCsvService,
    HolidayClaimsService,
    UnpaidLeaveService,
    LeaveCalendarService,
    DayOffRegistry,
    PeriodLockRegistry,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
  exports: [
    LeaveAccrualService,
    UnpaidLeaveService,
    LeaveCalendarService,
    DayOffRegistry,
    PeriodLockRegistry,
    LeaveOverviewService,
  ],
})
export class LeaveModule {}
