import { ConflictException, Injectable } from '@nestjs/common';
import { and, desc, eq, gt, gte, lt, lte, sql } from 'drizzle-orm';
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

const DAY_MS = 86_400_000;

const INSERT_BATCH = 500;

@Injectable()
export class PunchesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: AttendanceSettingsService,
    private readonly days: AttendanceDaysService,
    private readonly locks: AttendanceLocksService,
  ) {}

  /**
   * Device batches. Unknown codes and punches in locked months are reported; repeats are ignored. A punch is the
   * same one only when the same device gave it the same id.
   */
  async import(
    tenant: TenantContext,
    deviceId: string,
    batch: { employeeCode: string; punchedAt: string; externalId: string }[],
    ids: Map<string, string>,
  ) {
    const unknown = [
      ...new Set(
        batch.map((p) => p.employeeCode).filter((code) => !ids.has(code)),
      ),
    ];
    const known = batch
      .filter((p) => ids.has(p.employeeCode))
      .map((p) => ({
        employeeId: ids.get(p.employeeCode)!,
        punchedAt: new Date(p.punchedAt),
        source: 'device' as const,
        externalId: `${deviceId}:${p.externalId}`,
        createdBy: tenant.userId,
      }));
    const { added, open } = await this.addOpen(tenant, known);
    return { added, unknown, locked: known.length - open.length };
  }

  /** Reads already matched to people, from a terminal's log. */
  fromDevice<
    T extends { employeeId: string; punchedAt: Date; externalId: string },
  >(tenant: TenantContext, reads: T[]) {
    return this.addOpen(
      tenant,
      reads.map((r) => ({
        ...r,
        source: 'device' as const,
        createdBy: tenant.userId,
      })),
    );
  }

  /** Adds those outside locked months, then works the touched days out once each. */
  private async addOpen<
    T extends typeof hrPunch.$inferInsert & { punchedAt: Date },
  >(tenant: TenantContext, rows: T[]) {
    const open = await this.inOpenMonths(tenant, rows);
    let added = 0;
    const spans = new Map<string, { first: Date; last: Date }>();
    for (let i = 0; i < open.length; i += INSERT_BATCH) {
      const batch = open.slice(i, i + INSERT_BATCH).map((r) => ({
        employeeId: r.employeeId,
        punchedAt: r.punchedAt,
        source: r.source,
        externalId: r.externalId,
        createdBy: r.createdBy,
      }));
      const inserted = await this.tenantDb.withTenantDb(tenant, (db) =>
        db.insert(hrPunch).values(batch).onConflictDoNothing().returning(),
      );
      added += inserted.length;
      for (const p of inserted) {
        const span = spans.get(p.employeeId) ?? {
          first: p.punchedAt,
          last: p.punchedAt,
        };
        if (p.punchedAt < span.first) span.first = p.punchedAt;
        if (p.punchedAt > span.last) span.last = p.punchedAt;
        spans.set(p.employeeId, span);
      }
    }
    for (const [employeeId, span] of spans)
      await this.days.recalculateSpan(
        tenant,
        employeeId,
        span.first,
        span.last,
      );
    return { added, open };
  }

  private async inOpenMonths<T extends { employeeId: string; punchedAt: Date }>(
    tenant: TenantContext,
    punches: T[],
  ): Promise<T[]> {
    // A punch belongs to its own date or, after a night shift, the one before: only those near a lock need working out.
    const near = (p: T) =>
      [-1, 0, 1].map((by) =>
        new Date(p.punchedAt.getTime() + by * DAY_MS).toISOString().slice(0, 7),
      );
    const locked = await this.locks.lockedMonths(tenant, [
      ...new Set(punches.flatMap(near)),
    ]);
    const open: T[] = [];
    for (const p of punches) {
      if (near(p).some((m) => locked.has(m))) {
        const date = await this.days.workDateFor(
          tenant,
          p.employeeId,
          p.punchedAt,
        );
        if (locked.has(date.slice(0, 7))) continue;
      }
      open.push(p);
    }
    return open;
  }

  async record(
    tenant: TenantContext,
    punch: NewPunch,
    place: PunchPlace | null = null,
  ) {
    await this.locks.assertOpen(
      tenant,
      [punch.employeeId],
      await this.days.workDateFor(tenant, punch.employeeId, punch.punchedAt),
    );
    const { duplicateSeconds } = await this.settings.get(tenant);
    const window = duplicateSeconds * 1000;
    const at = punch.punchedAt.getTime();
    const row = await this.tenantDb.withTenantDb(tenant, (tx) =>
      tx.transaction(async (db) => {
        // Two presses at once would both pass the check below.
        await db.execute(
          sql`select pg_advisory_xact_lock(hashtext(${`punch:${punch.employeeId}`}))`,
        );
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
      }),
    );
    await this.days.recalculateAround(tenant, punch.employeeId, row.punchedAt);
    return row;
  }

  async between(
    tenant: TenantContext,
    employeeId: string,
    from: string,
    to: string,
  ) {
    const [start, end] = await this.days.instants(tenant, from, to);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrPunch)
        .where(
          and(
            eq(hrPunch.employeeId, employeeId),
            gte(hrPunch.punchedAt, start),
            lt(hrPunch.punchedAt, end),
          ),
        )
        .orderBy(desc(hrPunch.punchedAt)),
    );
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
