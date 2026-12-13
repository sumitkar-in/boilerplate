import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { RoundingMode } from '../../core/money';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { UpdatePayrollSettingsDto } from './dto/payroll.dto';
import { prSettings } from './entities/payroll';

@Injectable()
export class PayrollSettingsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  /** The one settings row, created on first use so its defaults come from the table, not from code. */
  async read(db: NodePgDatabase) {
    await db.insert(prSettings).values({}).onConflictDoNothing();
    const [row] = await db.select().from(prSettings);
    return { ...row, roundingMode: row.roundingMode as RoundingMode };
  }

  get(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) => this.read(db));
  }

  update(tenant: TenantContext, dto: UpdatePayrollSettingsDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.read(db);
      await db
        .update(prSettings)
        .set({
          ...dto,
          ptState: dto.ptState?.toUpperCase(),
          updatedAt: new Date(),
        })
        .where(eq(prSettings.id, true));
      return this.read(db);
    });
  }
}
