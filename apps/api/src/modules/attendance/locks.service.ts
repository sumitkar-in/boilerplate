import { ConflictException, Injectable } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { hrAttendancePeriod, hrAttendancePersonLock } from './entities/period';

/** Which months are locked. Kept apart so that anything that writes attendance can ask. */
@Injectable()
export class AttendanceLocksService {
  constructor(private readonly tenantDb: TenantDbService) {}

  async lockedMonths(
    tenant: Pick<TenantContext, 'schemaName'>,
    months: string[],
  ): Promise<Set<string>> {
    if (!months.length) return new Set();
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ month: hrAttendancePeriod.month })
        .from(hrAttendancePeriod)
        .where(inArray(hrAttendancePeriod.month, months)),
    );
    return new Set(rows.map((r) => r.month));
  }

  /** The last frozen date in each month locked for one person alone. */
  async personLocks(
    tenant: Pick<TenantContext, 'schemaName'>,
    employeeId: string,
  ): Promise<Map<string, string>> {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrAttendancePersonLock)
        .where(eq(hrAttendancePersonLock.employeeId, employeeId)),
    );
    return new Map(rows.map((r) => [r.month, r.upTo]));
  }

  /** Refuses a change to a date that is frozen, for the month as a whole or for one of these people. */
  async assertOpen(
    tenant: Pick<TenantContext, 'schemaName'>,
    employeeIds: string[],
    ...dates: string[]
  ) {
    const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
    const locked = await this.lockedMonths(tenant, months);
    for (const id of new Set(employeeIds)) {
      const own = await this.personLocks(tenant, id);
      for (const date of dates) {
        const upTo = own.get(date.slice(0, 7));
        if (upTo && date <= upTo) locked.add(date.slice(0, 7));
      }
    }
    if (locked.size)
      throw new ConflictException(
        `Attendance for ${[...locked].join(', ')} is locked`,
      );
  }
}
