import { fiscalYears } from './domain/fiscal-years';
import { yearWarnings } from './year-checks';
import { blockerMessage, yearBlockers } from './year-blockers';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../../core/common/audit-log.service';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { EventsService } from '../../core/events/events.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  YearEndError,
  assertCloseable,
  closingJournals,
  fiscalYearOf,
  CALENDAR_YEAR_START,
} from './domain/year-end';
import { acLedger } from './entities/ledger';
import { acPeriodLockLog } from './entities/period-lock';
import { acVoucher, acVoucherLine, acSettings } from './entities/voucher';
import { acYearClose, acYearCloseVoucher } from './entities/year-close';
import { reverseLines, type DraftLine } from './domain/voucher';
import { PostingService } from './posting.service';
import { AccountingSettingsService } from './settings.service';

type Close = typeof acYearClose.$inferSelect;
const LIVE = ['pending', 'closed'] as const;

function rules<T>(work: () => T): T {
  try {
    return work();
  } catch (e) {
    if (e instanceof YearEndError) throw new BadRequestException(e.message);
    throw e;
  }
}

const dayBefore = (date: string) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/**
 * Year-end close (ADR 0099). A close is requested by one person and approved by another; approving posts one
 * closing journal per branch that moves income and expense into retained earnings, then locks the books through
 * the year end. Reopening needs a reason, reverses those journals and lifts the lock.
 */
@Injectable()
export class YearCloseService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly posting: PostingService,
    private readonly settings: AccountingSettingsService,
    private readonly events: EventsService,
    private readonly audit: AuditLogService,
    private readonly config: ConfigService,
    private readonly clock: TenantClock,
  ) {}

  async list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [s] = await db
        .select({ m: acSettings.fiscalYearStartMonth })
        .from(acSettings);
      const closes = await db
        .select()
        .from(acYearClose)
        .orderBy(desc(acYearClose.yearEnd), desc(acYearClose.requestedAt));
      return { startMonth: s?.m ?? 1, closes };
    });
  }

  /** Every fiscal year with anything in it, newest first, and where its close stands. */
  async years(tenant: TenantContext) {
    const { startMonth, closes } = await this.list(tenant);
    const first = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .select({ date: sql<string | null>`min(${acVoucher.voucherDate})` })
        .from(acVoucher);
      return row.date;
    });
    const today = await this.clock.today(tenant);
    return fiscalYears(first ?? today, today, startMonth).map((y) => ({
      ...y,
      status:
        closes.find(
          (c) =>
            c.yearEnd === y.end &&
            (LIVE as readonly string[]).includes(c.status),
        )?.status ?? 'open',
    }));
  }

  async setStartMonth(tenant: TenantContext, startMonth: number) {
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      const [live] = await db
        .select({ id: acYearClose.id })
        .from(acYearClose)
        .where(inArray(acYearClose.status, [...LIVE]))
        .limit(1);
      if (live)
        throw new ConflictException(
          'The fiscal year cannot change while a year is closed or waiting to be closed',
        );
      await db
        .update(acSettings)
        .set({ fiscalYearStartMonth: startMonth })
        .where(eq(acSettings.id, true));
    });
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.year.start_month',
      metadata: { startMonth },
    });
    return { startMonth };
  }

  /** What closing the year would move: each income and expense ledger's balance and the result. */
  async preview(tenant: TenantContext, yearEnd: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const groups = await this.balances(db, yearEnd);
      let profit = 0n;
      for (const g of groups) for (const r of g.rows) profit -= r.net;
      // The year that ends on that day, whether or not it can be closed yet.
      const [y, m, d] = yearEnd.split('-').map(Number);
      const start = new Date(Date.UTC(y - 1, m - 1, d + 1))
        .toISOString()
        .slice(0, 10);
      return {
        yearEnd,
        blockers: await yearBlockers(db, { start, end: yearEnd }),
        warnings: await yearWarnings(db, { start, end: yearEnd }),
        profitMinor: profit.toString(),
        branches: groups.length,
      };
    });
  }

  async request(tenant: TenantContext, yearEnd: string) {
    const today = await this.clock.today(tenant);
    const row = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [s] = await tx.select().from(acSettings).for('update');
        const [last] = await tx
          .select({ e: acYearClose.yearEnd })
          .from(acYearClose)
          .where(inArray(acYearClose.status, [...LIVE]))
          .orderBy(desc(acYearClose.yearEnd))
          .limit(1);
        const [open] = await tx
          .select({ id: acYearClose.id })
          .from(acYearClose)
          .where(
            and(
              eq(acYearClose.yearEnd, yearEnd),
              inArray(acYearClose.status, [...LIVE]),
            ),
          );
        if (open)
          throw new ConflictException(
            'This year already has a close waiting or done',
          );
        // Opening balances alone do not make a year that needs closing.
        const [first] = await tx
          .select({
            on: sql<string | null>`min(${acVoucher.voucherDate})::text`,
          })
          .from(acVoucherLine)
          .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
          .innerJoin(acLedger, eq(acLedger.id, acVoucherLine.ledgerId))
          .where(inArray(acLedger.nature, ['income', 'expense']));
        const year = rules(() =>
          assertCloseable({
            yearEnd,
            startMonth: s?.fiscalYearStartMonth ?? CALENDAR_YEAR_START,
            today,
            lastClosedEnd: last?.e ?? null,
            firstActivity: first.on,
          }),
        );
        await this.assertNothingOpen(tx, year);
        const [created] = await tx
          .insert(acYearClose)
          .values({
            yearStart: year.start,
            yearEnd: year.end,
            requestedBy: tenant.userId,
          })
          .returning();
        return created;
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.year.close_requested',
      metadata: { closeId: row.id, yearEnd },
    });
    return row;
  }

  private async assertNothingOpen(
    tx: NodePgDatabase,
    year: { start: string; end: string },
  ) {
    const message = blockerMessage(await yearBlockers(tx, year));
    if (message) throw new ConflictException(message);
  }

  async cancel(tenant: TenantContext, id: string) {
    const row = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const c = await this.lock(tx, id);
        if (c.status !== 'pending')
          throw new ConflictException(`The close is already ${c.status}`);
        if (c.requestedBy !== tenant.userId)
          throw new ForbiddenException('Only the requester can cancel a close');
        const [done] = await tx
          .update(acYearClose)
          .set({
            status: 'cancelled',
            decidedBy: tenant.userId,
            decidedAt: sql`now()`,
          })
          .where(eq(acYearClose.id, id))
          .returning();
        return done;
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.year.close_cancelled',
      metadata: { closeId: id },
    });
    return row;
  }

  /** Approved by a second person: post the closing journals and lock the year. */
  async approve(tenant: TenantContext, id: string) {
    const done = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const c = await this.lock(tx, id);
        if (c.status !== 'pending')
          throw new ConflictException(`The close is already ${c.status}`);
        if (c.requestedBy === tenant.userId)
          throw new ForbiddenException(
            'Someone else must approve your own close request',
          );
        await this.assertNothingOpen(tx, {
          start: c.yearStart,
          end: c.yearEnd,
        });
        const [{ c: currency } = { c: null }] = await tx
          .select({ c: acSettings.baseCurrency })
          .from(acSettings);
        if (!currency)
          throw new ConflictException(
            'Set the base currency before closing a year',
          );
        const retained = await this.settings.systemLedgerId(
          tx,
          'retained_earnings',
        );
        const typeId = await this.settings.journalVoucherTypeId(tx);
        const vouchers: string[] = [];
        for (const g of await this.balances(tx, c.yearEnd)) {
          const journals = closingJournals(g.rows, retained);
          for (const [i, lines] of journals.entries()) {
            const posted = await this.posting.postWithin(tx, {
              voucherTypeId: typeId,
              voucherDate: c.yearEnd,
              currency,
              narration: `Year-end close ${c.yearStart} to ${c.yearEnd}`,
              lines,
              idempotencyKey: `yearclose:${c.id}:${g.branchId ?? 'none'}${i ? `:${i}` : ''}`,
              branchId: g.branchId ?? undefined,
              closing: true,
              source: { type: 'year_close', id: c.id },
              actorId: tenant.userId,
            });
            vouchers.push(posted.voucher.id);
          }
        }
        if (vouchers.length > 0)
          await tx
            .insert(acYearCloseVoucher)
            .values(
              vouchers.map((voucherId) => ({ closeId: c.id, voucherId })),
            );
        await this.setLock(
          tx,
          c.yearEnd,
          `Year-end close ${c.yearEnd}`,
          c.requestedBy,
        );
        await this.events.publish(tx, {
          type: 'accounting.year.closed',
          payload: { closeId: c.id, yearEnd: c.yearEnd },
          actorId: tenant.userId,
        });
        const [row] = await tx
          .update(acYearClose)
          .set({
            status: 'closed',
            decidedBy: tenant.userId,
            decidedAt: sql`now()`,
          })
          .where(eq(acYearClose.id, id))
          .returning();
        return { row, vouchers: vouchers.length };
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.year.closed',
      metadata: { closeId: id, vouchers: done.vouchers },
    });
    return done.row;
  }

  /** Only the latest closed year can be reopened, so retained earnings never skip a year. */
  async reopen(tenant: TenantContext, id: string, reason: string) {
    const why = reason.trim();
    const min = this.config.getOrThrow<number>('REASON_MIN_LENGTH');
    if (why.length < min)
      throw new BadRequestException(
        `A reason of at least ${min} characters is required to reopen a year`,
      );
    const row = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const c = await this.lock(tx, id);
        if (c.status !== 'closed')
          throw new ConflictException('Only a closed year can be reopened');
        const [later] = await tx
          .select({ id: acYearClose.id })
          .from(acYearClose)
          .where(
            and(
              eq(acYearClose.status, 'closed'),
              sql`${acYearClose.yearEnd} > ${c.yearEnd}`,
            ),
          )
          .limit(1);
        if (later)
          throw new ConflictException('Reopen the later closed year first');
        // Lift the lock to the day before the year, so the reversals can be dated the year end.
        await this.setLock(
          tx,
          dayBefore(c.yearStart),
          why,
          tenant.userId,
          true,
        );
        const links = await tx
          .select()
          .from(acYearCloseVoucher)
          .where(eq(acYearCloseVoucher.closeId, c.id));
        for (const link of links) {
          const reversed = await this.reverseClosing(tx, link.voucherId, {
            voucherDate: c.yearEnd,
            narration: `Reopened year ${c.yearStart} to ${c.yearEnd}: ${why}`,
            idempotencyKey: `yearclose-reopen:${c.id}:${link.voucherId}`,
            actorId: tenant.userId,
          });
          await tx
            .update(acYearCloseVoucher)
            .set({ reversalVoucherId: reversed.voucher.id })
            .where(
              and(
                eq(acYearCloseVoucher.closeId, c.id),
                eq(acYearCloseVoucher.voucherId, link.voucherId),
              ),
            );
        }
        await this.events.publish(tx, {
          type: 'accounting.year.reopened',
          payload: { closeId: c.id, yearEnd: c.yearEnd },
          actorId: tenant.userId,
        });
        const [done] = await tx
          .update(acYearClose)
          .set({
            status: 'reopened',
            reopenedBy: tenant.userId,
            reopenedAt: sql`now()`,
            reopenReason: why,
          })
          .where(eq(acYearClose.id, id))
          .returning();
        return done;
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.year.reopened',
      metadata: { closeId: id, reason: why },
    });
    return row;
  }

  /** A closing journal has no bills or allocations, so its reversal is the mirror image, still marked closing. */
  private async reverseClosing(
    tx: NodePgDatabase,
    voucherId: string,
    input: {
      voucherDate: string;
      narration: string;
      idempotencyKey: string;
      actorId: string;
    },
  ) {
    const [v] = await tx
      .select()
      .from(acVoucher)
      .where(eq(acVoucher.id, voucherId));
    assertFound(v, 'Voucher');
    const lines = await tx
      .select()
      .from(acVoucherLine)
      .where(eq(acVoucherLine.voucherId, voucherId))
      .orderBy(asc(acVoucherLine.lineNo));
    const draft: DraftLine[] = lines.map((l) => ({
      ledgerId: l.ledgerId,
      side: l.debitMinor > 0n ? 'debit' : 'credit',
      minor: l.debitMinor > 0n ? l.debitMinor : l.creditMinor,
      narration: l.narration,
    }));
    return this.posting.postWithin(tx, {
      voucherTypeId: v.voucherTypeId,
      voucherDate: input.voucherDate,
      currency: v.currency,
      narration: input.narration,
      lines: reverseLines(draft),
      idempotencyKey: input.idempotencyKey,
      reversalOfId: v.id,
      branchId: v.branchId ?? undefined,
      closing: true,
      actorId: input.actorId,
    });
  }

  /** The fiscal year that holds a date, for the screens. */
  async yearOf(tenant: TenantContext, date: string) {
    const { startMonth } = await this.list(tenant);
    return rules(() => fiscalYearOf(date, startMonth));
  }

  private async lock(tx: NodePgDatabase, id: string): Promise<Close> {
    const [c] = await tx
      .select()
      .from(acYearClose)
      .where(eq(acYearClose.id, id))
      .for('update');
    assertFound(c, 'Year close');
    return c;
  }

  /** Locks the books through `date` (or lifts the lock back to it), logging it like any other lock change. */
  private async setLock(
    tx: NodePgDatabase,
    date: string,
    reason: string,
    changedBy: string,
    lower = false,
  ) {
    const [s] = await tx.select().from(acSettings).for('update');
    const previous = s?.lockedThrough ?? null;
    if (!lower && previous && previous >= date) return;
    await tx
      .update(acSettings)
      .set({ lockedThrough: date })
      .where(eq(acSettings.id, true));
    await tx.insert(acPeriodLockLog).values({
      previousLockedThrough: previous,
      lockedThrough: date,
      reason,
      changedBy,
    });
  }

  /** Each income and expense ledger's balance per branch up to the year end, closing journals included. */
  private async balances(db: NodePgDatabase, yearEnd: string) {
    const net = sql<string>`sum(${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor})`;
    const rows = await db
      .select({
        ledgerId: acLedger.id,
        branchId: acVoucher.branchId,
        net,
      })
      .from(acVoucherLine)
      .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
      .innerJoin(acLedger, eq(acLedger.id, acVoucherLine.ledgerId))
      .where(
        and(
          inArray(acLedger.nature, ['income', 'expense']),
          sql`${acVoucher.voucherDate} <= ${yearEnd}`,
        ),
      )
      .groupBy(acLedger.id, acVoucher.branchId);
    const byBranch = new Map<
      string | null,
      { ledgerId: string; net: bigint }[]
    >();
    for (const r of rows) {
      const list = byBranch.get(r.branchId) ?? [];
      list.push({ ledgerId: r.ledgerId, net: BigInt(r.net) });
      byBranch.set(r.branchId, list);
    }
    return [...byBranch].map(([branchId, rows]) => ({ branchId, rows }));
  }
}
