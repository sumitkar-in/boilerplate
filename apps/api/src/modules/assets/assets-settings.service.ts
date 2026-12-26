import { Injectable } from '@nestjs/common';
import type { RoundingMode } from '../../core/money';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { UpdateAssetsSettingsDto } from './dto/assets-actions.dto';
import { assetsSettings } from './entities/asset';

@Injectable()
export class AssetsSettingsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  /** The one settings row, created on first use so its defaults come from the table, not from code. */
  async read(db: NodePgDatabase) {
    await db.insert(assetsSettings).values({}).onConflictDoNothing();
    const [row] = await db.select().from(assetsSettings);
    return {
      gainLossLedgerId: row.gainLossLedgerId,
      roundingMode: row.roundingMode as RoundingMode,
      depreciationApproval: row.depreciationApproval,
      autoGenerateId: row.autoGenerateId,
      idPrefix: row.idPrefix,
      idPadding: row.idPadding,
    };
  }

  get(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) => this.read(db));
  }

  async update(tenant: TenantContext, dto: UpdateAssetsSettingsDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.read(db);
      await db
        .update(assetsSettings)
        .set({ ...dto, updatedAt: new Date() })
        .where(eq(assetsSettings.id, true));
      return this.read(db);
    });
  }
}
