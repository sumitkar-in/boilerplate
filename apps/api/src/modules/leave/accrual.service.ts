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
// Short: a period key holds 16 characters, and this one carries a date and a number.
const EXIT = 'x:';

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

  /** Posts everything due to one person up to a date. */
  async runFor(
    tenant: Pick<TenantContext, 'schemaName'>,
    employeeId: string,
    today: string,
  ) {
    const { byType, startMonth, stints } = await this.inputs(
      tenant,
      employeeId,
    );
    for (const [leaveTypeId, policies] of byType) {
      const account = {
        employeeId,
        leaveTypeId,
        policies,
        stints,
        startMonth,
      };
      await this.tenantDb.withTenantDb(tenant, (db) =>
        db.transaction((tx) => this.settle(tx, account, today)),
      );
    }
  }

  /**
   * Turns everything left of each encashable type into an encashment when someone leaves. Running it again for the
   * same leaving date posts nothing.
   */
  async encashOnExit(
    tenant: Pick<TenantContext, 'schemaName'>,
    employeeId: string,
    leftOn: string,
  ) {
    await this.runFor(tenant, employeeId, leftOn);
    const { byType, startMonth, stints } = await this.inputs(
      tenant,
      employeeId,
    );
    const year = leaveYearOf(leftOn, startMonth);
    for (const [leaveTypeId, policies] of byType) {
      // A type that can be encashed at all is paid out in full on leaving.
      const policy = inForce(policies, leftOn);
      if (!policy?.encashMaxUnits) continue;
      const account = {
        employeeId,
        leaveTypeId,
        policies,
        stints,
        startMonth,
      };
      const months = monthsOfYear(year, startMonth);
      const earned = prorate(
        policy.annualUnits,
        stints,
        { key: String(year), first: months[0].first, last: months[11].last },
        policy.roundingUnits,
      );
      await this.tenantDb.withTenantDb(tenant, (db) =>
        db.transaction(async (tx) => {
          await lockEmployeeLeave(tx, employeeId);
          // What the year end carried out or let lapse was still theirs on the day they left.
          const [{ balance, granted, made }] = await tx
            .select({
              balance: sql<number>`coalesce(sum(${leaveEntry.units}) filter (where not (${leaveEntry.periodKey} is not distinct from ${CLOSE} and ${leaveEntry.units} < 0)), 0)::int`,
              granted: sql<number>`coalesce(sum(${leaveEntry.units}) filter (where ${leaveEntry.kind} = 'accrual'), 0)::int`,
              made: sql<number>`count(*) filter (where ${leaveEntry.kind} = 'encashment' and ${leaveEntry.periodKey} like ${`${EXIT}%`})::int`,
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
                this.requestsOf(account, year),
                eq(leaveRequest.status, 'pending'),
              ),
            );
          // A grant for the whole year, made before the leaving date was known, was not all earned.
          const unearned =
            policy.accrual === 'yearly' ? Math.max(granted - earned, 0) : 0;
          const units = balance - waiting - unearned;
          if (units > 0)
            await this.post(tx, account, [
              {
                kind: 'encashment',
                units: -units,
                // Numbered, so preparing again after giving the days back records them again.
                periodKey: `${EXIT}${leftOn}:${made + 1}`,
                leaveYear: year,
              },
            ]);
        }),
      );
    }
  }

  /** Gives the days back where an exit was cancelled or moved before they were paid. */
  async undoExitEncashments(
    tenant: Pick<TenantContext, 'schemaName'>,
    entryIds: string[],
  ) {
    if (!entryIds.length) return;
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      const rows = await db
        .select()
        .from(leaveEntry)
        .where(inArray(leaveEntry.id, entryIds));
      await db
        .insert(leaveEntry)
        .values(
          rows.map((r) => ({
            employeeId: r.employeeId,
            leaveTypeId: r.leaveTypeId,
            kind: 'reversal' as const,
            units: -r.units,
            periodKey: r.periodKey,
            leaveYear: r.leaveYear,
          })),
        )
        .onConflictDoNothing();
    });
  }

  private async inputs(
    tenant: Pick<TenantContext, 'schemaName'>,
    employeeId: string,
  ) {
    const stints = (await this.roster.employment(tenant)).get(employeeId) ?? [];
    return this.tenantDb.withTenantDb(tenant, async (db) => ({
      stints,
      startMonth: (await this.setup.readSettings(db)).yearStartMonth,
      byType: groupBy(
        (
          await db
            .select({ policy: hrLeavePolicy })
            .from(hrLeavePolicy)
            .innerJoin(leaveType, eq(leaveType.id, hrLeavePolicy.leaveTypeId))
            .where(eq(leaveType.isActive, true))
            .orderBy(desc(hrLeavePolicy.effectiveFrom))
        ).map((p) => p.policy),
        (p) => p.leaveTypeId,
      ),
    }));
  }

  /**
   * Encashments recorded up to a date and not taken back, for whoever pays them. `units` is positive; `exitDate`
   * is set for one made because the person was leaving.
   */
  async encashments(tenant: Pick<TenantContext, 'schemaName'>, upTo: string) {
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(leaveEntry)
        .where(
          and(
            inArray(leaveEntry.kind, ['encashment', 'reversal']),
            lt(leaveEntry.createdAt, new Date(Date.parse(upTo) + 86_400_000)),
          ),
        ),
    );
    const key = (r: (typeof rows)[number]) =>
      `${r.employeeId}:${r.leaveTypeId}:${r.leaveYear}:${r.periodKey}`;
    const undone = new Set(
      rows
        .filter((r) => r.kind === 'reversal' && r.periodKey?.startsWith(EXIT))
        .map(key),
    );
    return rows
      .filter((r) => r.kind === 'encashment' && !undone.has(key(r)))
      .map((r) => ({
        id: r.id,
        employeeId: r.employeeId,
        units: -r.units,
        exitDate: r.periodKey?.startsWith(EXIT)
          ? r.periodKey.slice(EXIT.length).split(':')[0]
          : null,
      }));
  }
}
