import { Global, Module } from '@nestjs/common';
import { AuditLogService } from '../common/audit-log.service';
import { DelegationsService } from './delegations.service';
import { ApprovalsController } from './approvals.controller';
import { ApprovalsService } from './approvals.service';
import { ApproversService } from './approvers.service';
import { ChainsService } from './chains.service';
import { ApprovalRemindersService } from './reminders.service';

/** Imported by both the API and the worker; feature modules submit requests and register approver rules. */
@Global()
@Module({
  controllers: [ApprovalsController],
  providers: [
    ApprovalsService,
    ApproversService,
    ChainsService,
    ApprovalRemindersService,
    DelegationsService,
    AuditLogService,
  ],
  exports: [ApprovalsService, ApproversService, ApprovalRemindersService],
})
export class ApprovalsModule {}
