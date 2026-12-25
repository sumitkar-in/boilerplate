import { ConflictException, Injectable } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { hrAttendancePeriod } from './entities/period';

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

  /** Refuses a change to a date whose month is locked. */
  async assertOpen(
    tenant: Pick<TenantContext, 'schemaName'>,
    ...dates: string[]
  ) {
    const months = [...new Set(dates.map((d) => d.slice(0, 7)))];
    const locked = await this.lockedMonths(tenant, months);
    if (locked.size)
      throw new ConflictException(
        `Attendance for ${[...locked].join(', ')} is locked`,
      );
  }
}
