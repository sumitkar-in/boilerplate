import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { assetsAsset } from './entities/asset';
import { assetsCategory } from './entities/category';

@Injectable()
export class AssetsReportsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
  ) {}

  /** The register by category: what was paid, what has been written off, what is left. Disposed assets are left out. */
  async summary(tenant: TenantContext) {
    const scope = await this.access.scope(tenant);
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.execute<{
        category_id: string;
        code: string;
        name: string;
        assets: string;
        cost: string;
        depreciated: string;
      }>(sql`
        SELECT c.id AS category_id, c.code, c.name, count(a.id)::text AS assets,
               coalesce(sum(a.cost_minor), 0)::text AS cost,
               coalesce(sum(a.depreciated_minor), 0)::text AS depreciated
        FROM ${assetsCategory} c
        LEFT JOIN ${assetsAsset} a ON a.category_id = c.id AND a.status <> 'disposed'
          ${
            scope === null
              ? sql``
              : sql`AND a.branch_id IN (${sql.join(
                  scope.map((b) => sql`${b}`),
                  sql`, `,
                )})`
          }
        GROUP BY c.id, c.code, c.name
        ORDER BY c.code`),
    );
    return rows.rows.map((r) => ({
      categoryId: r.category_id,
      code: r.code,
      name: r.name,
      assets: Number(r.assets),
      costMinor: r.cost,
      depreciatedMinor: r.depreciated,
      bookValueMinor: (BigInt(r.cost) - BigInt(r.depreciated)).toString(),
    }));
  }
}
