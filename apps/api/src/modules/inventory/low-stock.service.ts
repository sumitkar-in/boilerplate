import { Injectable } from '@nestjs/common';
import { inArray, notInArray } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { NotificationsService } from '../notifications/notifications.service';
import type { LowStockSettingsDto } from './dto/low-stock.dto';
import { ivLowStockAlert, ivSettings } from './entities/settings';
import { lowStock } from './low-stock.query';
import { formatQuantity } from './domain/quantity';

const list = (text: string) => text.split(',').filter(Boolean);

/** Mails the items that have newly fallen to their reorder level. */
@Injectable()
export class LowStockService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly notifications: NotificationsService,
  ) {}

  settings(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db.select().from(ivSettings);
      return {
        enabled: row?.lowStockAlerts ?? false,
        recipients: list(row?.lowStockRecipients ?? ''),
      };
    });
  }

  save(tenant: TenantContext, dto: LowStockSettingsDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const values = {
        lowStockAlerts: dto.enabled,
        lowStockRecipients: dto.recipients.join(','),
        updatedAt: new Date(),
      };
      await db.update(ivSettings).set(values);
      return this.settings(tenant);
    });
  }

  /** Returns how many items were newly reported. Safe to run as often as wanted. */
  async run(tenant: TenantContext): Promise<number> {
    const { enabled, recipients } = await this.settings(tenant);
    if (!enabled || recipients.length === 0) return 0;
    const fresh = await this.tenantDb.withTenantDb(tenant, async (db) => {
      const low = await lowStock(db, undefined);
      const ids = low.map((i) => i.itemId);
      // Recovered items are forgotten, so a later fall is reported again.
      await db
        .delete(ivLowStockAlert)
        .where(
          ids.length ? notInArray(ivLowStockAlert.itemId, ids) : undefined,
        );
      const known = ids.length
        ? await db
            .select()
            .from(ivLowStockAlert)
            .where(inArray(ivLowStockAlert.itemId, ids))
        : [];
      const seen = new Set(known.map((k) => k.itemId));
      return low.filter((i) => !seen.has(i.itemId));
    });
    if (fresh.length === 0) return 0;
    const body = fresh
      .map(
        (i) =>
          `${i.sku} ${i.item}: ${formatQuantity(i.onHand, i.scale)} ${i.unit} left (reorder level ${formatQuantity(i.level, i.scale)})`,
      )
      .join('\n');
    for (const to of recipients)
      await this.notifications.sendEmail(tenant, to, 'Low stock', body);
    // Marked only after the mail is queued: a failure is tried again on the next run.
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(ivLowStockAlert)
        .values(fresh.map((i) => ({ itemId: i.itemId })))
        .onConflictDoNothing(),
    );
    return fresh.length;
  }
}
