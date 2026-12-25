import { Injectable, OnModuleInit } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { leaveEntry, leaveRequest } from './entities/leave';

/** Stops an employee with leave on record from being deleted. */
@Injectable()
export class LeaveGuards implements OnModuleInit {
  constructor(
    private readonly employees: EmployeesService,
    private readonly tenantDb: TenantDbService,
  ) {}

  onModuleInit() {
    this.employees.registerDeletionGuard((t, id) => this.reason(t, id));
  }

  private async reason(tenant: TenantContext, employeeId: string) {
    if (!tenant.enabledFeatures.has('leave')) return null;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      for (const table of [leaveEntry, leaveRequest]) {
        const [row] = await db
          .select({ id: table.id })
          .from(table)
          .where(eq(table.employeeId, employeeId))
          .limit(1);
        if (row)
          return 'This employee has leave on record. Record that they left instead of deleting them';
      }
      return null;
    });
  }
}
