import { ConflictException, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, lte } from 'drizzle-orm';
import type { PunchSource } from '@boilerplate/contracts';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AttendanceDaysService } from './days.service';
import type { PunchPlace } from './capture.service';
import { hrPunch } from './entities/attendance';
import { hrPunchLocation } from './entities/capture';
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

  /** Device batches: unknown codes and locked months are reported, repeats are ignored. */
  async import(
    tenant: TenantContext,
    batch: { employeeCode: string; punchedAt: string; externalId: string }[],
    ids: Map<string, string>,
  ) {
    const unknown = [
      ...new Set(
        batch.map((p) => p.employeeCode).filter((code) => !ids.has(code)),
      ),
    ];
    const rows = batch
      .filter((p) => ids.has(p.employeeCode))
      .map((p) => ({
        employeeId: ids.get(p.employeeCode)!,
        punchedAt: new Date(p.punchedAt),
        source: 'device' as const,
        externalId: p.externalId,
        createdBy: tenant.userId,
      }));
    if (!rows.length) return { added: 0, unknown };
    await this.locks.assertOpen(
      tenant,
      ...rows.map((r) => r.punchedAt.toISOString()),
    );
    const added = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.insert(hrPunch).values(rows).onConflictDoNothing().returning(),
    );
    for (const p of added)
      await this.days.recalculateAround(tenant, p.employeeId, p.punchedAt);
    return { added: added.length, unknown };
  }

  async record(
    tenant: TenantContext,
    punch: NewPunch,
    place: PunchPlace | null = null,
  ) {
    await this.locks.assertOpen(
      tenant,
      await this.days.workDateFor(tenant, punch.employeeId, punch.punchedAt),
    );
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
      if (place)
        await db
          .insert(hrPunchLocation)
          .values({ punchId: created.id, ...place });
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
