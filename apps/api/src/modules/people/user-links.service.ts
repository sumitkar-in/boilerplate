import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { ApprovalsService } from '../../core/approvals';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { MembershipsService } from '../../core/tenants/memberships.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { hrUserLink } from './entities/hr-user-link';

/** How self-service knows who is asking. Email is never used for this. */
@Injectable()
export class UserLinksService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly memberships: MembershipsService,
    private readonly approvals: ApprovalsService,
  ) {}

  /** The employee a login is, or undefined. */
  async employeeIdFor(tenant: TenantContext, userId: string) {
    if (!tenant.enabledFeatures.has('people'))
      throw new ConflictException('Turn on People to use self-service');
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(hrUserLink).where(eq(hrUserLink.userId, userId)),
    );
    return row?.employeeId;
  }

  /** The employee a login is, read on the caller's connection. */
  async employeeIdOn(db: NodePgDatabase, userId: string) {
    const [row] = await db
      .select()
      .from(hrUserLink)
      .where(eq(hrUserLink.userId, userId));
    return row?.employeeId;
  }

  /** Logins of those employees, in the order given; employees without one are left out. */
  async userIdsFor(db: NodePgDatabase, employeeIds: string[]) {
    if (!employeeIds.length) return [];
    const rows = await db
      .select()
      .from(hrUserLink)
      .where(inArray(hrUserLink.employeeId, employeeIds));
    const byEmployee = new Map(rows.map((r) => [r.employeeId, r.userId]));
    return employeeIds.flatMap((id) => byEmployee.get(id) ?? []);
  }

  async userIdFor(tenant: TenantContext, employeeId: string) {
    const [userId] = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.userIdsFor(db, [employeeId]),
    );
    return userId ?? null;
  }

  /** The caller's own employee record; no link means no self-service. */
  async self(tenant: TenantContext) {
    const id = await this.employeeIdFor(tenant, tenant.userId);
    assertFound(id, 'Employee record for this login');
    return this.employees.findOne(tenant, id);
  }

  /** Links a member of this tenant to an employee, or removes the link with null. */
  async set(tenant: TenantContext, employeeId: string, userId: string | null) {
    await this.employees.findOne(tenant, employeeId);
    if (
      userId &&
      !(await this.memberships.getMembership(tenant.tenantId, userId))
    )
      throw new BadRequestException('That user is not a member of this tenant');
    const result = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx
          .delete(hrUserLink)
          .where(eq(hrUserLink.employeeId, employeeId));
        if (!userId) return { employeeId, userId: null };
        await tx
          .insert(hrUserLink)
          .values({ employeeId, userId, linkedBy: tenant.userId });
        return { employeeId, userId };
      }),
    );
    await this.approvals.reassignOpen(tenant);
    return result;
  }
}
