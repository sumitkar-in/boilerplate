import { hrEmploymentHistory } from './entities/hr';
import { hrPersonal } from './entities/hr-personal';
import { Injectable } from '@nestjs/common';
import { PiiService } from './pii.service';
import { and, asc, desc, eq, gt, inArray } from 'drizzle-orm';
import { groupBy } from '../../core/common/group-by';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { activeDays, statusFor } from './domain/hr';
import {
  hrIdentifier,
  hrPayrollStatus,
  hrProfile,
  hrStint,
} from './entities/hr';

export interface RosterEntry {
  employeeId: string;
  employeeCode: string;
  /** Days of the month inside an employment stint. */
  activeDays: number;
  dateOfBirth: string | null;
  /** The stints themselves, for a rule that changes part-way through a month. */
  stints: { joinedOn: string; leftOn: string | null }[];
  daysInMonth: number;
  /** First day of the earliest stint, for service-length rules such as gratuity. */
  firstJoinedOn: string;
  /** Their employment ends in this month, so it is the last payroll that can take their tax. */
  leaving: boolean;
}

/** Who is paid in a month and for how many days. Payroll reads this through the People index, never the tables. */
@Injectable()
export class RosterService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly pii: PiiService,
  ) {}

  /** Every stint of everyone with an HR profile, oldest first, by employee. */
  async employment(tenant: Pick<TenantContext, 'schemaName'>) {
    const stints = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(hrStint).orderBy(asc(hrStint.joinedOn)),
    );
    return groupBy(stints, (s) => s.employeeId);
  }

  /** The branch on someone's HR profile, if any. */
  async branchOf(
    tenant: Pick<TenantContext, 'schemaName'>,
    employeeId: string,
  ) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ branchId: hrProfile.branchId })
        .from(hrProfile)
        .where(eq(hrProfile.employeeId, employeeId)),
    );
    return row?.branchId ?? null;
  }

  /** The grade on someone's HR profile, if any. */
  async gradeOf(tenant: Pick<TenantContext, 'schemaName'>, employeeId: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ gradeId: hrProfile.gradeId })
        .from(hrProfile)
        .where(eq(hrProfile.employeeId, employeeId)),
    );
    return row?.gradeId ?? null;
  }

  /** The branch on each person's HR profile. */
  async branchesOf(
    tenant: Pick<TenantContext, 'schemaName'>,
    employeeIds: string[],
    on?: string,
  ): Promise<Map<string, string | null>> {
    if (!employeeIds.length) return new Map();
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          employeeId: hrProfile.employeeId,
          branchId: hrProfile.branchId,
        })
        .from(hrProfile)
        .where(inArray(hrProfile.employeeId, employeeIds)),
    );
    const at = new Map(rows.map((r) => [r.employeeId, r.branchId]));
    if (!on) return at;
    // Undo the moves made after that day. A plain edit is a correction and stays.
    const later = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrEmploymentHistory)
        .where(
          and(
            inArray(hrEmploymentHistory.employeeId, employeeIds),
            inArray(hrEmploymentHistory.event, ['transfer', 'promotion']),
            gt(hrEmploymentHistory.eventDate, on),
          ),
        )
        .orderBy(desc(hrEmploymentHistory.eventDate)),
    );
    for (const move of later)
      if (move.changes?.branchId)
        at.set(move.employeeId, move.changes.branchId.from as string | null);
    return at;
  }

  /** Someone's latest employment stint. */
  async lastStint(
    tenant: Pick<TenantContext, 'schemaName'>,
    employeeId: string,
  ) {
    const stints = (await this.employment(tenant)).get(employeeId) ?? [];
    return stints.at(-1) ?? null;
  }

  /** Months before one in which someone's current employment had them on the payroll. */
  async payrollMonthsBefore(
    tenant: Pick<TenantContext, 'schemaName'>,
    employeeId: string,
    month: string,
  ) {
    const stint = await this.lastStint(tenant, employeeId);
    const entries = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrPayrollStatus)
        .where(eq(hrPayrollStatus.employeeId, employeeId)),
    );
    const months: string[] = [];
    const first = entries.map((e) => e.effectiveMonth).sort()[0];
    if (!stint || !first) return months;
    const joined = stint.joinedOn.slice(0, 7);
    for (let at = first > joined ? first : joined; at < month;) {
      if (statusFor(entries, at)?.status === 'payroll') months.push(at);
      const [y, m] = at.split('-').map(Number);
      at = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
    }
    return months;
  }

  /** Employee ids for the codes a device knows people by. */
  async idsByCode(
    tenant: Pick<TenantContext, 'schemaName'>,
    codes: string[],
  ): Promise<Map<string, string>> {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          code: hrProfile.employeeCode,
          employeeId: hrProfile.employeeId,
        })
        .from(hrProfile)
        .where(inArray(hrProfile.employeeCode, [...new Set(codes)])),
    );
    return new Map(rows.map((r) => [r.code, r.employeeId]));
  }

  /** `month` is `YYYY-MM`. Employees on the payroll that month with at least one active day. */
  async forMonth(tenant: TenantContext, month: string): Promise<RosterEntry[]> {
    const from = `${month}-01`;
    const [y, m] = month.split('-').map(Number);
    const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const to = `${month}-${String(daysInMonth).padStart(2, '0')}`;
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const statuses = await db.select().from(hrPayrollStatus);
      const byEmployee = new Map<string, typeof statuses>();
      for (const s of statuses)
        byEmployee.set(s.employeeId, [
          ...(byEmployee.get(s.employeeId) ?? []),
          s,
        ]);
      const paid = [...byEmployee]
        .filter(([, rows]) => statusFor(rows, month)?.status === 'payroll')
        .map(([id]) => id);
      if (!paid.length) return [];
      const [stints, profiles, personal] = await Promise.all([
        db
          .select()
          .from(hrStint)
          .where(inArray(hrStint.employeeId, paid))
          .orderBy(asc(hrStint.joinedOn)),
        db.select().from(hrProfile).where(inArray(hrProfile.employeeId, paid)),
        db
          .select()
          .from(hrPersonal)
          .where(inArray(hrPersonal.employeeId, paid)),
      ]);
      const born = new Map(personal.map((p) => [p.employeeId, p.dateOfBirth]));
      const code = new Map(profiles.map((p) => [p.employeeId, p.employeeCode]));
      return paid
        .map((employeeId) => {
          const own = stints.filter((s) => s.employeeId === employeeId);
          return {
            employeeId,
            employeeCode: code.get(employeeId) ?? '',
            activeDays: activeDays(own, from, to),
            dateOfBirth: born.get(employeeId) ?? null,
            stints: own.map((s) => ({
              joinedOn: s.joinedOn,
              leftOn: s.leftOn,
            })),
            daysInMonth,
            firstJoinedOn: own[0]?.joinedOn ?? from,
            // The latest stint: someone who left and came back within the month is staying.
            leaving: (own.at(-1)?.leftOn ?? '9999') <= to,
          };
        })
        .filter((r) => r.activeDays > 0)
        .sort((a, b) => a.employeeCode.localeCompare(b.employeeCode));
    });
  }

  /** Everyone with an HR profile who has not left by the date. */
  async activeIds(tenant: TenantContext, on: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          id: hrProfile.employeeId,
          leavingDate: hrProfile.leavingDate,
        })
        .from(hrProfile),
    );
    return rows
      .filter((r) => !r.leavingDate || r.leavingDate >= on)
      .map((r) => r.id);
  }

  /**
   * Unmasked bank account and bank code, for building a payment file. Callers must be allowed to export pay data;
   * the values never go in a log or a list response.
   */
  async bankDetails(
    tenant: TenantContext,
    employeeIds: string[],
  ): Promise<Map<string, { account?: string; code?: string }>> {
    const out = new Map<string, { account?: string; code?: string }>();
    if (!employeeIds.length) return out;
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrIdentifier)
        .where(
          and(
            inArray(hrIdentifier.employeeId, employeeIds),
            inArray(hrIdentifier.kind, ['bank_account', 'bank_code']),
          ),
        ),
    );
    for (const r of rows) {
      const cur = out.get(r.employeeId) ?? {};
      const value = this.pii.open(
        {
          tenantId: tenant.tenantId,
          employeeId: r.employeeId,
          kind: r.kind,
        },
        r.value,
      );
      if (r.kind === 'bank_account') cur.account = value;
      else cur.code = value;
      out.set(r.employeeId, cur);
    }
    return out;
  }
}
