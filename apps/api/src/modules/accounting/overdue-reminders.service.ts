import { Injectable } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, lt, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { formatMoney } from '@boilerplate/contracts';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { NotificationsService } from '../notifications';
import { AllocationsService } from './allocations.service';
import { dueStages } from './domain/provision';
import { acBill } from './entities/bill';
import { acBillReminder } from './entities/bill-reminder';
import { acParty } from './entities/party';
import { acSettings, acVoucher } from './entities/voucher';

const DAY_MS = 86_400_000;
/** Bills read at a time. */
const BATCH = 500;

/**
 * Mails customers about overdue bills, once per bill per stage, and only where a tenant has set the stages. What is
 * owed is read just before sending, so a bill paid in the meantime is not chased.
 */
@Injectable()
export class OverdueRemindersService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly allocations: AllocationsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Returns how many mails were queued. */
  async run(tenant: TenantContext, today: string): Promise<number> {
    const [settings] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select({ days: acSettings.reminderDays }).from(acSettings),
    );
    const stages = settings?.days ?? [];
    if (!stages.length) return 0;
    const earliest = Math.min(...stages);
    const overdueBy = new Date(Date.parse(today) - (earliest - 1) * DAY_MS)
      .toISOString()
      .slice(0, 10);
    let queued = 0;
    for (let offset = 0; ; offset += BATCH) {
      const page = await this.overdue(tenant, overdueBy, offset);
      for (const bill of page) {
        const days = Math.round(
          (Date.parse(today) - Date.parse(bill.dueDate)) / DAY_MS,
        );
        queued += await this.remind(tenant, bill, days, stages);
      }
      if (page.length < BATCH) return queued;
    }
  }

  /** Unreversed customer bills past due, with an address to write to. */
  private overdue(tenant: TenantContext, before: string, offset: number) {
    const reversal = alias(acVoucher, 'reversal');
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          id: acBill.id,
          billNo: acBill.billNo,
          dueDate: acBill.dueDate,
          currency: acBill.currency,
          voucherId: acBill.voucherId,
          amountMinor: acBill.amountMinor,
          email: sql<string>`${acParty.email}`,
        })
        .from(acBill)
        .innerJoin(acParty, eq(acParty.id, acBill.partyId))
        .leftJoin(reversal, eq(reversal.reversalOfId, acBill.voucherId))
        .where(
          and(
            eq(acBill.direction, 'receivable'),
            lt(acBill.dueDate, before),
            isNull(reversal.id),
            sql`${acBill.amountMinor} > ac_net_allocated_to_bill(${acBill.id})`,
            sql`coalesce(${acParty.email}, '') <> ''`,
          ),
        )
        .orderBy(asc(acBill.id))
        .limit(BATCH)
        .offset(offset),
    );
  }

  private async remind(
    tenant: TenantContext,
    bill: {
      id: string;
      billNo: string;
      dueDate: string;
      currency: string;
      voucherId: string;
      amountMinor: bigint;
      email: string;
    },
    days: number,
    stages: number[],
  ): Promise<number> {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        // Held so that two runs cannot both mail the same bill.
        await tx
          .select({ id: acBill.id })
          .from(acBill)
          .where(eq(acBill.id, bill.id))
          .for('update');
        const sent = await tx
          .select({ stage: acBillReminder.stageDays })
          .from(acBillReminder)
          .where(inArray(acBillReminder.billId, [bill.id]));
        const due = dueStages(stages, days, new Set(sent.map((s) => s.stage)));
        if (!due.length) return 0;
        const owed = (
          await this.allocations.outstandingOfBills(tx, [bill])
        ).get(bill.id)!;
        if (owed <= 0n) return 0;
        await this.notifications.sendEmail(
          tenant,
          bill.email,
          `Payment reminder: ${bill.billNo}`,
          `${formatMoney(owed.toString(), bill.currency, 'en-IN')} of bill ${bill.billNo}, due ${bill.dueDate}, is still unpaid.`,
          [],
          tx,
        );
        await tx
          .insert(acBillReminder)
          .values(due.map((stageDays) => ({ billId: bill.id, stageDays })));
        return 1;
      }),
    );
  }
}
