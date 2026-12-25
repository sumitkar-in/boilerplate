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

@Module({
  imports: [EmployeesModule, PeopleModule, TenantsModule],
  controllers: [LeaveAdminController, LeaveSelfController],
  providers: [
    LeaveApprovalOutcome,
    LeaveGuards,
    LeaveSetupService,
    LeaveRequestsService,
    // cron providers are registered below this line, one per generated job — see scripts/generators/generate-cron-job.js
  ],
})
export class LeaveModule {}
