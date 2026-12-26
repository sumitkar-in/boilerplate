import { ConflictException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, asc, eq, isNull, ne, sql } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { boundedKey } from '../../core/common/idempotency-key';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { PostingService } from '../accounting';
import { EmployeesService } from '../employees';
import { RosterService } from '../people';
import { prWeeklyPay } from './entities/claim';
import { prAdjustment, prRun } from './entities/payroll';
import { WEEKLY_PAY_LOCK, weeklyOut } from './weekly-pay.service';

type Row = typeof prWeeklyPay.$inferSelect;

/** What follows a paid week: its bank file, its wage slip, and taking it back if it was wrong. */
@Injectable()
export class WeeklyDocumentsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly clock: TenantClock,
    private readonly posting: PostingService,
    private readonly roster: RosterService,
    private readonly employees: EmployeesService,
  ) {}

  /** Reverses the payment and cancels its recovery. The row stays, and the week can be worked out again. */
  async reverse(tenant: TenantContext, id: string, reason: string) {
    const today = await this.clock.today(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx.execute(WEEKLY_PAY_LOCK);
        const [found] = await tx
          .select()
          .from(prWeeklyPay)
          .where(eq(prWeeklyPay.id, id))
          .for('update');
        const row = assertFound(found, 'Weekly payment');
        if (row.status !== 'paid')
          throw new ConflictException('Only a paid week can be reversed');
        const [recovery] = await tx
          .select()
          .from(prAdjustment)
          .where(
            and(
              eq(prAdjustment.source, 'weekly'),
              eq(prAdjustment.sourceId, id),
            ),
          )
          .for('update');
        if (recovery?.appliedRunId) {
          // An approval under way finishes first, and is then seen.
          const [run] = await tx
            .select({ status: prRun.status })
            .from(prRun)
            .where(eq(prRun.id, recovery.appliedRunId))
            .for('update');
          if (run && run.status !== 'draft')
            throw new ConflictException(
              'An approved run has already taken this back: correct it with an arrear',
            );
        }
        const { voucher } = await this.posting.reverseWithin(
          tx,
          row.voucherId!,
          {
            voucherDate: today,
            narration: `Wages on account reversed: ${reason}`,
            idempotencyKey: boundedKey(`payroll:weekly:reverse:${id}`),
            actorId: tenant.userId,
          },
        );
        if (recovery)
          await tx
            .update(prAdjustment)
            .set({ cancelledAt: sql`clock_timestamp()` })
            .where(eq(prAdjustment.id, recovery.id));
        const [updated] = await tx
          .update(prWeeklyPay)
          .set({
            status: 'reversed',
            reversedBy: tenant.userId,
            reversedAt: new Date(),
            reversalVoucherId: voucher.id,
            reversalReason: reason,
          })
          .where(eq(prWeeklyPay.id, id))
          .returning();
        return weeklyOut(updated);
      }),
    );
  }

  /** Puts paid amounts that are in no file yet into a new one. Bank details are checked first. */
  async claim(tenant: TenantContext, weekStart: string, ledgerId: string) {
    const due = and(
      eq(prWeeklyPay.weekStart, weekStart),
      eq(prWeeklyPay.status, 'paid'),
      eq(prWeeklyPay.paidLedgerId, ledgerId),
      isNull(prWeeklyPay.paymentBatchId),
    );
    const first = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(prWeeklyPay).where(due),
    );
    if (!first.length)
      throw new ConflictException(
        'Nothing is left to pay; an earlier file can be built again',
      );
    await this.bankRows(tenant, first);
    const batch = randomUUID();
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx.execute(WEEKLY_PAY_LOCK);
        const rows = await tx.select().from(prWeeklyPay).where(due);
        const checked = new Set(first.map((r) => r.id));
        if (!rows.length || rows.some((r) => !checked.has(r.id)))
          throw new ConflictException('The week changed; try again');
        await tx.update(prWeeklyPay).set({ paymentBatchId: batch }).where(due);
      }),
    );
    return batch;
  }

  /** The lines of one file. A payment reversed since is left out, so it is not sent. */
  async rows(tenant: TenantContext, batchId: string) {
    const found = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(prWeeklyPay)
        .where(
          and(
            eq(prWeeklyPay.paymentBatchId, batchId),
            ne(prWeeklyPay.status, 'reversed'),
          ),
        )
        .orderBy(asc(prWeeklyPay.employeeId), asc(prWeeklyPay.fromDate)),
    );
    const first = assertFound(found[0], 'Payment batch');
    return {
      weekStart: first.weekStart,
      rows: await this.bankRows(tenant, found),
    };
  }

  /** What one paid week's slip says. */
  async slip(tenant: TenantContext, id: string) {
    const [found] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(prWeeklyPay).where(eq(prWeeklyPay.id, id)),
    );
    const row = assertFound(found, 'Weekly payment');
    if (row.status !== 'paid')
      throw new ConflictException('A wage slip is given for a paid week');
    const person = await this.employees.findOne(tenant, row.employeeId);
    return { row: weeklyOut(row), employeeName: person.name };
  }

  /** A week that crosses a month has two rows for a person: the file pays them as one line. */
  private async bankRows(tenant: TenantContext, rows: Row[]) {
    const ids = [...new Set(rows.map((r) => r.employeeId))];
    const [bank, names] = await Promise.all([
      this.roster.bankDetails(tenant, ids),
      this.employees.namesOf(tenant, ids),
    ]);
    const missing = ids.filter((id) => {
      const b = bank.get(id);
      return !b?.account || !b.code;
    });
    if (missing.length)
      throw new ConflictException(
        `No bank details for: ${missing.map((id) => names.get(id) ?? id).join(', ')}`,
      );
    const lines = new Map<string, Row[]>();
    for (const r of rows) {
      const key = `${r.employeeId}:${r.currency}`;
      lines.set(key, [...(lines.get(key) ?? []), r]);
    }
    return [...lines.values()].map((own) => {
      const id = own[0].employeeId;
      return {
        name: names.get(id) ?? '',
        account: bank.get(id)!.account!,
        bankCode: bank.get(id)!.code!,
        amountMinor: own.reduce((t, r) => t + r.amountMinor, 0n).toString(),
        currency: own[0].currency,
      };
    });
  }
}
