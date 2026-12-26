import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { UpdateHrSettingsDto } from './dto/people.dto';
import { hrSettings } from './entities/hr';

@Injectable()
export class PeopleSettingsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  /** The one settings row, created on first use so its defaults come from the table, not from code. */
  async read(db: NodePgDatabase) {
    await db.insert(hrSettings).values({}).onConflictDoNothing();
    const [row] = await db.select().from(hrSettings);
    return {
      codePrefix: row.codePrefix,
      codePadding: row.codePadding,
      probationMonths: row.probationMonths,
      documentMaxMb: row.documentMaxMb,
      noticeDays: row.noticeDays,
      exitClearanceAreas: row.exitClearanceAreas,
    };
  }

  get(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) => this.read(db));
  }

  update(tenant: TenantContext, dto: UpdateHrSettingsDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.read(db);
      await db
        .update(hrSettings)
        .set({ ...dto, updatedAt: new Date() })
        .where(eq(hrSettings.id, true));
      return this.read(db);
    });
  }
}
