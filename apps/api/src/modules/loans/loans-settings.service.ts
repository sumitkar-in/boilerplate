import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { RoundingMode } from '../../core/money';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { UpdateLoansSettingsDto } from './dto/loans.dto';
import { lnSettings } from './entities/settings';

@Injectable()
export class LoansSettingsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  /** The one settings row, created on first use so its defaults come from the table, not from code. */
  async read(db: NodePgDatabase) {
    await db.insert(lnSettings).values({}).onConflictDoNothing();
    const [row] = await db.select().from(lnSettings);
    return {
      roundingMode: row.roundingMode as RoundingMode,
      defaultPenaltyBp: row.defaultPenaltyBp,
    };
  }

  get(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) => this.read(db));
  }

  update(tenant: TenantContext, dto: UpdateLoansSettingsDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.read(db);
      await db
        .update(lnSettings)
        .set({ ...dto, updatedAt: new Date() })
        .where(eq(lnSettings.id, true));
      return this.read(db);
    });
  }
}
