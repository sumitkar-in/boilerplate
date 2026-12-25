import { ForbiddenException, Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { hasPermission } from '../../core/rbac/permissions';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { SaveReportDto } from './dto/report.dto';
import { retailSavedReport } from './entities/report';
import { ReportTablesService } from './report-tables.service';

/** Named report definitions, shared by everyone who reads reports. */
@Injectable()
export class SavedReportsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly tables: ReportTablesService,
  ) {}

  list(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(retailSavedReport).orderBy(asc(retailSavedReport.name)),
    );
  }

  async save(tenant: TenantContext, dto: SaveReportDto) {
    this.tables.groupsOf(dto.definition);
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .insert(retailSavedReport)
        .values({
          name: dto.name.trim(),
          definition: { ...dto.definition },
          createdBy: tenant.userId,
        })
        .returning(),
    );
    return row;
  }

  /** Its author removes a saved report; so may someone who approves. */
  async remove(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [found] = await db
        .select()
        .from(retailSavedReport)
        .where(eq(retailSavedReport.id, id));
      const row = assertFound(found, 'Saved report');
      if (
        row.createdBy !== tenant.userId &&
        !hasPermission(tenant.permissions, 'retail:bills:approve')
      )
        throw new ForbiddenException('Only its author may remove this report');
      await db.delete(retailSavedReport).where(eq(retailSavedReport.id, id));
      return { ok: true as const };
    });
  }
}
