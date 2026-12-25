import { Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { groupBy } from '../../core/common/group-by';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { RosterService } from '../people';
import {
  closeYear,
  lapsedCarry,
  monthStart,
  monthlyShare,
  monthsOfYear,
  prorate,
  type Period,
  type Stint,
} from './domain/accrual';
import { leaveYearOf } from './domain/leave-days';
import { leaveEntry, leaveRequest, leaveType } from './entities/leave';
import { hrLeavePolicy } from './entities/hr-leave-policy';
import { lockEmployeeLeave } from './ledger';
import { LeaveSetupService } from './setup.service';

type Policy = typeof hrLeavePolicy.$inferSelect;
type Account = {
  employeeId: string;
  leaveTypeId: string;
  /** Newest first. */
  policies: Policy[];
  stints: Stint[];
  startMonth: number;
};
type Entry = Pick<
  typeof leaveEntry.$inferInsert,
  'kind' | 'units' | 'periodKey' | 'leaveYear'
>;

const CLOSE = 'close';
const CARRY_EXPIRY = 'carry-expiry';

const inForce = (policies: Policy[], on: string) =>
  policies.find((p) => p.effectiveFrom <= on);

/**
 * Posts what is due up to a date: accrual, the year-end close and lapsing of carried leave. Every entry has a
 * period key, so running it again posts nothing.
 */
@Injectable()
export class LeaveAccrualService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly roster: RosterService,
    private readonly setup: LeaveSetupService,
  ) {}

  async run(
    tenant: Pick<TenantContext, 'tenantId' | 'schemaName'>,
    today: string,
  ): Promise<{ posted: number }> {
    const employment = await this.roster.employment(tenant);
    const { startMonth, policies } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => ({
        startMonth: (await this.setup.readSettings(db)).yearStartMonth,
        policies: await db
          .select({ policy: hrLeavePolicy })
          .from(hrLeavePolicy)
          .innerJoin(leaveType, eq(leaveType.id, hrLeavePolicy.leaveTypeId))
          .where(eq(leaveType.isActive, true))
          .orderBy(desc(hrLeavePolicy.effectiveFrom)),
      }),
    );
    const byType = groupBy(
      policies.map((p) => p.policy),
      (p) => p.leaveTypeId,
    );
    let posted = 0;
    for (const [employeeId, stints] of employment) {
      for (const [leaveTypeId, own] of byType) {
        const account = {
          employeeId,
          leaveTypeId,
          policies: own,
          stints,
          startMonth,
        };
        posted += await this.tenantDb.withTenantDb(tenant, (db) =>
          db.transaction((tx) => this.settle(tx, account, today)),
        );
      }
    }
    return { posted };
  }

  private async settle(tx: NodePgDatabase, account: Account, today: string) {
    await lockEmployeeLeave(tx, account.employeeId);
    const year = leaveYearOf(today, account.startMonth);
    let posted = 0;
    if (!(await this.isClosed(tx, account, year - 1))) {
      posted += await this.accrue(tx, account, year - 1, today);
      posted += await this.close(tx, account, year - 1);
    }
    posted += await this.accrue(tx, account, year, today);
    return posted + (await this.lapse(tx, account, year, today));
  }

  private async accrue(
    tx: NodePgDatabase,
    account: Account,
    year: number,
    today: string,
  ) {
    const months = monthsOfYear(year, account.startMonth);
    const whole: Period = {
      key: String(year),
      first: months[0].first,
      last: months[11].last,
    };
    const due: Entry[] = [];
    const add = (period: Period, policy: Policy, share: number) => {
      const units = prorate(
        share,
        account.stints,
        period,
        policy.roundingUnits,
      );
      if (units)
        due.push({
          kind: 'accrual',
          units,
          periodKey: period.key,
          leaveYear: year,
        });
    };
    months.forEach((month, index) => {
      const policy = inForce(account.policies, month.first);
      if (policy?.accrual === 'monthly' && month.first <= today)
        add(month, policy, monthlyShare(policy.annualUnits, index));
    });
    // A yearly grant follows the policy in force when it is made, at or after the year starts.
    const granted = inForce(
      account.policies,
      today < whole.last ? today : whole.last,
    );
    if (granted?.accrual === 'yearly' && whole.first <= today)
      add(whole, granted, granted.annualUnits);
    return this.post(tx, account, due);
  }

  private async isClosed(tx: NodePgDatabase, account: Account, year: number) {
    const [row] = await tx
      .select({ id: leaveEntry.id })
      .from(leaveEntry)
      .where(and(this.entries(account, year), eq(leaveEntry.periodKey, CLOSE)))
      .limit(1);
    return !!row;
  }

  private async close(tx: NodePgDatabase, account: Account, year: number) {
    const lastDay = monthsOfYear(year, account.startMonth)[11].last;
    const policy = inForce(account.policies, lastDay);
    if (!policy) return 0;
    const [{ balance }] = await tx
      .select({
        balance: sql<number>`coalesce(sum(${leaveEntry.units}), 0)::int`,
      })
      .from(leaveEntry)
      .where(this.entries(account, year));
    const [{ waiting }] = await tx
      .select({
        waiting: sql<number>`coalesce(sum(${leaveRequest.units}), 0)::int`,
      })
      .from(leaveRequest)
      .where(
        and(
          eq(leaveRequest.employeeId, account.employeeId),
          eq(leaveRequest.leaveTypeId, account.leaveTypeId),
          eq(leaveRequest.leaveYear, year),
          eq(leaveRequest.status, 'pending'),
        ),
      );
    const { carried, expired } = closeYear(
      balance - waiting,
      policy.carryForwardMaxUnits,
    );
    const close = { periodKey: CLOSE, leaveYear: year };
    return this.post(tx, account, [
      { ...close, kind: 'carry_forward', units: -carried },
      { ...close, kind: 'expiry', units: -expired },
      {
        kind: 'carry_forward',
        units: carried,
        periodKey: CLOSE,
        leaveYear: year + 1,
      },
    ]);
  }

  private async lapse(
    tx: NodePgDatabase,
    account: Account,
    year: number,
    today: string,
  ) {
    const first = monthStart(year, account.startMonth, 0);
    const policy = inForce(account.policies, first);
    if (!policy?.carryForwardExpiryMonths) return 0;
    const cutoff = monthStart(
      year,
      account.startMonth,
      policy.carryForwardExpiryMonths,
    );
    if (today < cutoff) return 0;
    const [carried] = await tx
      .select({ units: leaveEntry.units })
      .from(leaveEntry)
      .where(
        and(
          this.entries(account, year),
          eq(leaveEntry.kind, 'carry_forward'),
          eq(leaveEntry.periodKey, CLOSE),
        ),
      );
    if (!carried) return 0;
    const [{ used }] = await tx
      .select({
        used: sql<number>`coalesce(sum(${leaveRequest.units}), 0)::int`,
      })
      .from(leaveRequest)
      .where(
        and(
          this.requestsOf(account, year),
          inArray(leaveRequest.status, ['pending', 'approved']),
          lt(leaveRequest.fromDate, cutoff),
        ),
      );
    const [{ balance, encashed }] = await tx
      .select({
        balance: sql<number>`coalesce(sum(${leaveEntry.units}), 0)::int`,
        encashed: sql<number>`coalesce(-sum(${leaveEntry.units}) filter (where ${leaveEntry.kind} = 'encashment'), 0)::int`,
      })
      .from(leaveEntry)
      .where(this.entries(account, year));
    const [{ waiting }] = await tx
      .select({
        waiting: sql<number>`coalesce(sum(${leaveRequest.units}), 0)::int`,
      })
      .from(leaveRequest)
      .where(
        and(this.requestsOf(account, year), eq(leaveRequest.status, 'pending')),
      );
    // Encashed days are used too, and lapsing never takes more than is still there.
    const lapsed = Math.min(
      lapsedCarry(carried.units, used + encashed),
      Math.max(balance - waiting, 0),
    );
    return this.post(tx, account, [
      {
        kind: 'expiry',
        units: -lapsed,
        periodKey: CARRY_EXPIRY,
        leaveYear: year,
      },
    ]);
  }

  private requestsOf(account: Account, year: number) {
    return and(
      eq(leaveRequest.employeeId, account.employeeId),
      eq(leaveRequest.leaveTypeId, account.leaveTypeId),
      eq(leaveRequest.leaveYear, year),
    );
  }

  private entries(account: Account, year: number) {
    return and(
      eq(leaveEntry.employeeId, account.employeeId),
      eq(leaveEntry.leaveTypeId, account.leaveTypeId),
      eq(leaveEntry.leaveYear, year),
    );
  }

  private async post(tx: NodePgDatabase, account: Account, entries: Entry[]) {
    const rows = entries.filter((e) => e.units !== 0);
    if (!rows.length) return 0;
    const inserted = await tx
      .insert(leaveEntry)
      .values(
        rows.map((e) => ({
          ...e,
          employeeId: account.employeeId,
          leaveTypeId: account.leaveTypeId,
        })),
      )
      .onConflictDoNothing()
      .returning({ id: leaveEntry.id });
    return inserted.length;
  }

  /** Encashments recorded up to a date, for whoever pays them. `units` is positive. */
  async encashments(tenant: Pick<TenantContext, 'schemaName'>, upTo: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          id: leaveEntry.id,
          employeeId: leaveEntry.employeeId,
          units: leaveEntry.units,
        })
        .from(leaveEntry)
        .where(
          and(
            eq(leaveEntry.kind, 'encashment'),
            lt(leaveEntry.createdAt, new Date(Date.parse(upTo) + 86_400_000)),
          ),
        ),
    );
    return rows.map((r) => ({ ...r, units: -r.units }));
  }
}
