import { Injectable } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import { formatMoney, ORG_BRANCH_ACCESS_BYPASS } from '@boilerplate/contracts';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { NotificationsService } from '../notifications/notifications.service';
import type { SupplierRemindersDto } from './dto/supplier.dto';
import { retailSettings, retailSupplierReminder } from './entities/retail';
import { RetailSettingsService } from './settings.service';
import { SuppliersService } from './suppliers.service';

/** How many bills are read, and at most listed in one mail, at a time. */
const BATCH = 500;

type DueBill = {
  id: string;
  partyName: string;
  billNo: string;
  dueDate: string | null;
  currency: string;
  outstandingMinor: string;
};

/** Mails the shop's own people the supplier bills that are due or nearly due. Nothing goes to suppliers. */
@Injectable()
export class SupplierRemindersService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly settings: RetailSettingsService,
    private readonly suppliers: SuppliersService,
    private readonly notifications: NotificationsService,
  ) {}

  get(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const cfg = await this.settings.read(db);
      return {
        enabled: cfg.supplierReminders,
        recipients: cfg.supplierReminderRecipients.split(',').filter(Boolean),
        daysBefore: cfg.supplierReminderDays,
      };
    });
  }

  async save(tenant: TenantContext, dto: SupplierRemindersDto) {
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.settings.read(db);
      await db.update(retailSettings).set({
        supplierReminders: dto.enabled,
        supplierReminderRecipients: dto.recipients.join(','),
        supplierReminderDays: dto.daysBefore,
        updatedAt: new Date(),
      });
    });
    return this.get(tenant);
  }

  /** Returns how many bills were newly reported. */
  async run(tenant: TenantContext, today: string): Promise<number> {
    const { enabled, recipients, daysBefore } = await this.get(tenant);
    if (!enabled || recipients.length === 0) return 0;
    const until = new Date(Date.parse(today) + daysBefore * 86_400_000)
      .toISOString()
      .slice(0, 10);
    const everyBranch = {
      ...tenant,
      permissions: new Set([ORG_BRANCH_ACCESS_BYPASS]),
    };
    // Bills come soonest due first, undated last: read on until one is not yet due.
    let reported = 0;
    for (let offset = 0; ; offset += BATCH) {
      const { rows } = await this.suppliers.dues(everyBranch, {
        limit: BATCH,
        offset,
      });
      const page = rows as unknown as DueBill[];
      const soon = page.filter((b) => b.dueDate !== null && b.dueDate <= until);
      reported += await this.mail(tenant, recipients, soon);
      if (page.length < BATCH || soon.length < page.length) return reported;
    }
  }

  private async mail(
    tenant: TenantContext,
    recipients: string[],
    soon: DueBill[],
  ): Promise<number> {
    if (soon.length === 0) return 0;
    const sent = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(retailSupplierReminder)
        .where(
          inArray(
            retailSupplierReminder.billId,
            soon.map((b) => b.id),
          ),
        ),
    );
    const seen = new Set(sent.map((s) => s.billId));
    const fresh = soon.filter((b) => !seen.has(b.id));
    if (fresh.length === 0) return 0;
    const body = fresh
      .map(
        (b) =>
          `${b.partyName}, bill ${b.billNo}: ${formatMoney(b.outstandingMinor, b.currency, 'en-IN')} due ${b.dueDate}`,
      )
      .join('\n');
    for (const to of recipients)
      await this.notifications.sendEmail(
        tenant,
        to,
        'Supplier bills due',
        body,
      );
    // Marked only after the mail is queued: a failure is tried again on the next run.
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(retailSupplierReminder)
        .values(fresh.map((b) => ({ billId: b.id })))
        .onConflictDoNothing(),
    );
    return fresh.length;
  }
}
