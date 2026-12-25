import { Injectable } from '@nestjs/common';
import { and, eq, gt } from 'drizzle-orm';
import { formatMoney, ORG_BRANCH_ACCESS_BYPASS } from '@boilerplate/contracts';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  AllocationsService,
  OpenBillsService,
  PartiesService,
} from '../accounting';
import { NotificationsService } from '../notifications/notifications.service';
import { addDays, splitDues, type OpenBill } from './domain/customer-messages';
import type { CustomerMessagingDto } from './dto/customer-messaging.dto';
import {
  retailCustomerMessage,
  type CustomerMessageKind,
} from './entities/customer-message';
import { retailSettings } from './entities/retail';
import { RetailSettingsService } from './settings.service';

const PAGE = 500;
const money = (minor: string, currency: string) =>
  formatMoney(minor, currency, 'en-IN');

type Settlement = {
  voucherId: string;
  lineNo: number;
  number: string;
  voucherKind: string;
  voucherDate: string;
  partyId: string;
  currency: string;
  amountMinor: string;
};

/**
 * Emails to customers about their own money: a bill falling due, overdue bills, and a receipt. Each kind is off
 * until turned on, goes only to a customer with an email address, and is logged so a rerun sends nothing twice.
 */
@Injectable()
export class CustomerMessagesService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: RetailSettingsService,
    private readonly bills: OpenBillsService,
    private readonly allocations: AllocationsService,
    private readonly parties: PartiesService,
    private readonly notifications: NotificationsService,
  ) {}

  private config(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) => this.settings.read(db));
  }

  async get(tenant: TenantContext) {
    const cfg = await this.config(tenant);
    return {
      dueAlertDays: cfg.customerDueAlertDays,
      overdueEveryDays: cfg.customerOverdueEveryDays,
      receipts: cfg.customerReceiptsSince !== null,
    };
  }

  async save(tenant: TenantContext, dto: CustomerMessagingDto, today: string) {
    const cfg = await this.config(tenant);
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.update(retailSettings).set({
        customerDueAlertDays: dto.dueAlertDays ?? null,
        customerOverdueEveryDays: dto.overdueEveryDays ?? null,
        // Receipts start from the day they are switched on: no flood of old ones.
        customerReceiptsSince: dto.receipts
          ? (cfg.customerReceiptsSince ?? today)
          : null,
        updatedAt: new Date(),
      }),
    );
    return this.get(tenant);
  }

  /** Returns how many emails were queued. */
  async run(tenant: TenantContext, today: string): Promise<number> {
    const cfg = await this.config(tenant);
    const everyBranch = {
      ...tenant,
      permissions: new Set([ORG_BRANCH_ACCESS_BYPASS]),
    };
    let sent = 0;
    const days = cfg.customerDueAlertDays;
    const every = cfg.customerOverdueEveryDays;
    if (days !== null || every !== null) {
      const { due, overdue } = splitDues(
        await this.openBills(everyBranch),
        today,
        days,
      );
      for (const bill of due)
        sent += await this.send(tenant, 'due', bill.id, bill.partyId, today, {
          subject: `Payment due on ${bill.dueDate}`,
          body: `Bill ${bill.billNo} of ${money(bill.outstandingMinor, bill.currency)} is due on ${bill.dueDate}.`,
        });
      if (every !== null)
        for (const [partyId, bills] of overdue)
          sent += await this.send(
            tenant,
            'overdue',
            partyId,
            partyId,
            today,
            {
              subject: 'Overdue bills',
              body: [
                'These bills are past their due date:',
                ...bills.map(
                  (b) =>
                    `${b.billNo}: ${money(b.outstandingMinor, b.currency)}, due ${b.dueDate}`,
                ),
              ].join('\n'),
            },
            addDays(today, -every),
          );
    }
    if (cfg.customerReceiptsSince)
      sent += await this.receipts(
        everyBranch,
        tenant,
        cfg.customerReceiptsSince,
        today,
      );
    return sent;
  }

  private async openBills(tenant: TenantContext): Promise<OpenBill[]> {
    const all: OpenBill[] = [];
    for (let offset = 0; ; offset += PAGE) {
      const { rows } = await this.bills.list(tenant, {
        direction: 'receivable',
        status: 'open',
        limit: PAGE,
        offset,
      });
      all.push(...(rows as unknown as OpenBill[]));
      if (rows.length < PAGE) return all;
    }
  }

  private async receipts(
    reader: TenantContext,
    tenant: TenantContext,
    since: string,
    today: string,
  ) {
    let sent = 0;
    for (let offset = 0; ; offset += PAGE) {
      const { rows } = await this.allocations.settlements(reader, {
        direction: 'receivable',
        show: 'all',
        limit: PAGE,
        offset,
      });
      for (const r of rows as unknown as Settlement[]) {
        // Money received only: a credit note also settles, but nothing was paid.
        if (r.voucherKind !== 'receipt' || r.voucherDate < since) continue;
        sent += await this.send(
          tenant,
          'receipt',
          `${r.voucherId}:${r.lineNo}`,
          r.partyId,
          today,
          {
            subject: `Receipt ${r.number}`,
            body: `We received ${money(r.amountMinor, r.currency)} on ${r.voucherDate}. Receipt ${r.number}.`,
          },
        );
      }
      if (rows.length < PAGE) return sent;
    }
  }

  /** `after` allows the same thing again once the last one is that old; without it, once ever. */
  private async send(
    tenant: TenantContext,
    kind: CustomerMessageKind,
    ref: string,
    partyId: string,
    today: string,
    mail: { subject: string; body: string },
    after?: string,
  ): Promise<number> {
    const [seen] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: retailCustomerMessage.id })
        .from(retailCustomerMessage)
        .where(
          and(
            eq(retailCustomerMessage.kind, kind),
            eq(retailCustomerMessage.ref, ref),
            after ? gt(retailCustomerMessage.sentOn, after) : undefined,
          ),
        )
        .limit(1),
    );
    if (seen) return 0;
    const email = (await this.parties.contact(tenant, partyId))?.email;
    if (!email) return 0;
    await this.notifications.sendEmail(tenant, email, mail.subject, mail.body);
    // Logged after the mail is queued: a failure is tried again on the next run.
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(retailCustomerMessage)
        .values({ kind, ref, partyId, sentOn: today })
        .onConflictDoNothing(),
    );
    return 1;
  }
}
