import { Injectable, OnModuleInit } from '@nestjs/common';
import { ApproversService, type ApprovalTenant } from '../../core/approvals';
import { EmployeesService } from '../employees';
import { UserLinksService } from './user-links.service';

/** Answers "who is above this employee" for the approval engine. */
@Injectable()
export class PeopleApprovers implements OnModuleInit {
  constructor(
    private readonly approvers: ApproversService,
    private readonly employees: EmployeesService,
    private readonly links: UserLinksService,
  ) {}

  onModuleInit() {
    this.approvers.register('reporting_line', async (tenant, employeeId) =>
      this.logins(tenant, await this.above(tenant, employeeId)),
    );
    this.approvers.register(
      'reporting_manager',
      async (tenant, employeeId, rule) => {
        const line = await this.above(tenant, employeeId);
        return this.logins(
          tenant,
          line.slice((rule.level ?? 1) - 1, rule.level ?? 1),
        );
      },
    );
  }

  private above(tenant: ApprovalTenant, employeeId: string) {
    return this.employees.managerChain(tenant, employeeId);
  }

  private logins(tenant: ApprovalTenant, employeeIds: string[]) {
    if (!tenant.enabledFeatures.has('people')) return Promise.resolve([]);
    return this.links.userIdsFor(tenant, employeeIds);
  }
}
