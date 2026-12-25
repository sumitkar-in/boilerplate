import { ConflictException, Injectable } from '@nestjs/common';
import { and, desc, eq, sql } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { TenantClock } from '../../core/tenants/tenant-clock';
import { EmployeesService } from '../employees';
import type { EncashDto, LeavePolicyDto } from './dto/policy.dto';
import { leaveEntry, leaveRequest, leaveType } from './entities/leave';
import { hrLeavePolicy } from './entities/hr-leave-policy';
import { lockEmployeeLeave } from './ledger';

@Injectable()
export class LeavePoliciesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly clock: TenantClock,
  ) {}

  list(tenant: TenantContext, leaveTypeId: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrLeavePolicy)
        .where(eq(hrLeavePolicy.leaveTypeId, leaveTypeId))
        .orderBy(desc(hrLeavePolicy.effectiveFrom)),
    );
  }

  async add(tenant: TenantContext, leaveTypeId: string, dto: LeavePolicyDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [type] = await db
        .select({ id: leaveType.id })
        .from(leaveType)
        .where(eq(leaveType.id, leaveTypeId));
      assertFound(type, 'Leave type');
      const [row] = await db
        .insert(hrLeavePolicy)
        .values({ ...dto, leaveTypeId, createdBy: tenant.userId })
        .returning();
      return row;
    });
  }

  /** Takes days out of the balance to be paid instead. The policy in force caps what one year can encash. */
  async encash(tenant: TenantContext, dto: EncashDto) {
    await this.employees.findOne(tenant, dto.employeeId);
    const today = await this.clock.today(tenant);
    const own = and(
      eq(leaveEntry.employeeId, dto.employeeId),
      eq(leaveEntry.leaveTypeId, dto.leaveTypeId),
      eq(leaveEntry.leaveYear, dto.leaveYear),
    );
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await lockEmployeeLeave(tx, dto.employeeId);
        const policy = (await this.policiesOf(tx, dto.leaveTypeId)).find(
          (p) => p.effectiveFrom <= today,
        );
        const [totals] = await tx
          .select({
            balance: sql<number>`coalesce(sum(${leaveEntry.units}), 0)::int`,
            encashed: sql<number>`coalesce(-sum(${leaveEntry.units}) filter (where ${leaveEntry.kind} = 'encashment'), 0)::int`,
          })
          .from(leaveEntry)
          .where(own);
        const [{ waiting }] = await tx
          .select({
            waiting: sql<number>`coalesce(sum(${leaveRequest.units}), 0)::int`,
          })
          .from(leaveRequest)
          .where(
            and(
              eq(leaveRequest.employeeId, dto.employeeId),
              eq(leaveRequest.leaveTypeId, dto.leaveTypeId),
              eq(leaveRequest.leaveYear, dto.leaveYear),
              eq(leaveRequest.status, 'pending'),
            ),
          );
        if (totals.encashed + dto.units > (policy?.encashMaxUnits ?? 0))
          throw new ConflictException(
            'That is more than the policy allows to be encashed',
          );
        if (dto.units > totals.balance - waiting)
          throw new ConflictException('Not enough leave balance');
        const [row] = await tx
          .insert(leaveEntry)
          .values({
            ...dto,
            units: -dto.units,
            kind: 'encashment',
            createdBy: tenant.userId,
          })
          .returning();
        return row;
      }),
    );
  }

  private policiesOf(
    db: Parameters<typeof lockEmployeeLeave>[0],
    leaveTypeId: string,
  ) {
    return db
      .select()
      .from(hrLeavePolicy)
      .where(eq(hrLeavePolicy.leaveTypeId, leaveTypeId))
      .orderBy(desc(hrLeavePolicy.effectiveFrom));
  }
}
