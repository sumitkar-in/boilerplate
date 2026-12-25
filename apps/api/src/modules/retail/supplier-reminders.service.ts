import { Injectable } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import { ORG_BRANCH_ACCESS_BYPASS } from '@boilerplate/contracts';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { NotificationsService } from '../notifications/notifications.service';
import type { SupplierRemindersDto } from './dto/supplier.dto';
import { retailSettings, retailSupplierReminder } from './entities/retail';
import { RetailSettingsService } from './settings.service';
import { SuppliersService } from './suppliers.service';

/** The most bills one run reads; the rest are picked up by the next run. */
const BATCH = 500;

const money = (minor: string, currency: string) =>
  `${currency} ${(BigInt(minor) / 100n).toString()}.${(BigInt(minor) % 100n).toString().padStart(2, '0')}`;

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
    const { rows } = await this.suppliers.dues(everyBranch, {
      limit: BATCH,
      offset: 0,
    });
    const due = rows as unknown as Array<{
      id: string;
      partyName: string;
      billNo: string;
      dueDate: string | null;
      currency: string;
      outstandingMinor: string;
    }>;
    const soon = due.filter((b) => b.dueDate !== null && b.dueDate <= until);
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
          `${b.partyName}, bill ${b.billNo}: ${money(b.outstandingMinor, b.currency)} due ${b.dueDate}`,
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
