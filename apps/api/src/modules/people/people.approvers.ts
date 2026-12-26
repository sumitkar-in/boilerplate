import { Injectable, OnModuleInit } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  ApprovalsService,
  ApproversService,
  type ApprovalTenant,
} from '../../core/approvals';
import { EmployeesService } from '../employees';
import { UserLinksService } from './user-links.service';

/** Answers "who is above this employee" for the approval engine. */
@Injectable()
export class PeopleApprovers implements OnModuleInit {
  constructor(
    private readonly approvers: ApproversService,
    private readonly employees: EmployeesService,
    private readonly links: UserLinksService,
    private readonly approvals: ApprovalsService,
  ) {}

  onModuleInit() {
    this.approvers.register('reporting_line', async (db, tenant, employeeId) =>
      this.logins(
        db,
        tenant,
        await this.employees.managerChain(db, employeeId),
      ),
    );
    this.approvers.register(
      'reporting_manager',
      async (db, tenant, employeeId, rule) => {
        const line = await this.employees.managerChain(db, employeeId);
        const level = rule.level ?? 1;
        return this.logins(db, tenant, line.slice(level - 1, level));
      },
    );
    this.approvers.registerDepartment(async (db, tenant, userId) => {
      if (!tenant.enabledFeatures.has('people')) return null;
      const employeeId = await this.links.employeeIdOn(db, userId);
      if (!employeeId) return null;
      return this.employees.departmentOf(db, employeeId);
    });
    this.employees.onReportingChange((tenant) =>
      this.approvals.reassignOpen(tenant),
    );
  }

  private logins(
    db: NodePgDatabase,
    tenant: ApprovalTenant,
    employeeIds: string[],
  ) {
    if (!tenant.enabledFeatures.has('people')) return Promise.resolve([]);
    return this.links.userIdsFor(db, employeeIds);
  }
}
