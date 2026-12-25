import { ConflictException, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, lte } from 'drizzle-orm';
import type { PunchSource } from '@boilerplate/contracts';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AttendanceDaysService } from './days.service';
import { hrPunch } from './entities/attendance';
import { AttendanceLocksService } from './locks.service';
import { AttendanceSettingsService } from './settings.service';

type NewPunch = {
  employeeId: string;
  punchedAt: Date;
  source: PunchSource;
  note?: string;
};

@Injectable()
export class PunchesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: AttendanceSettingsService,
    private readonly days: AttendanceDaysService,
    private readonly locks: AttendanceLocksService,
  ) {}

  async record(tenant: TenantContext, punch: NewPunch) {
    await this.locks.assertOpen(tenant, punch.punchedAt.toISOString());
    const { duplicateSeconds } = await this.settings.get(tenant);
    const window = duplicateSeconds * 1000;
    const at = punch.punchedAt.getTime();
    const row = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [near] = await db
        .select({ id: hrPunch.id })
        .from(hrPunch)
        .where(
          and(
            eq(hrPunch.employeeId, punch.employeeId),
            gt(hrPunch.punchedAt, new Date(at - window)),
            lte(hrPunch.punchedAt, new Date(at + window)),
          ),
        )
        .limit(1);
      if (near) throw new ConflictException('That punch is already recorded');
      const [created] = await db
        .insert(hrPunch)
        .values({ ...punch, createdBy: tenant.userId })
        .returning();
      return created;
    });
    await this.days.recalculateAround(tenant, punch.employeeId, row.punchedAt);
    return row;
  }

  recent(tenant: TenantContext, employeeId: string, limit: number) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrPunch)
        .where(eq(hrPunch.employeeId, employeeId))
        .orderBy(desc(hrPunch.punchedAt))
        .limit(limit),
    );
  }
}
