import { Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, lte } from 'drizzle-orm';
import { TenantCrudService } from '../../core/common/crud/tenant-crud.service';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { acTaxRate } from './entities/tax';
import { acTaxCode } from './entities/tax-code';

@Injectable()
export class TaxCodesService extends TenantCrudService<typeof acTaxCode> {
  constructor(
    tenantDb: TenantDbService,
    private readonly clock: TenantClock,
  ) {
    super(tenantDb, acTaxCode, 'Tax Code', {
      fields: {
        code: acTaxCode.code,
        name: acTaxCode.name,
        kind: acTaxCode.kind,
        rateClass: acTaxCode.rateClass,
        isActive: acTaxCode.isActive,
        createdAt: acTaxCode.createdAt,
      },
      searchFields: ['code', 'name', 'kind', 'rateClass'],
      defaultSort: { field: 'createdAt', direction: 'desc' },
    });
  }

  override async findAll(tenant: TenantContext, query: ListQueryDto = {}) {
    const page = await super.findAll(tenant, query);
    const rows = page.rows as Array<typeof acTaxCode.$inferSelect>;
    const ids = rows.map((r) => r.id);
    if (ids.length === 0) return page;
    const today = await this.clock.today(tenant);
    const rates = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(acTaxRate)
        .where(
          and(
            inArray(acTaxRate.taxCodeId, ids),
            lte(acTaxRate.effectiveFrom, today),
            eq(acTaxRate.retired, false),
          ),
        )
        .orderBy(desc(acTaxRate.effectiveFrom), desc(acTaxRate.id)),
    );

    // Keep latest rate per (taxCodeId, scope, component), then sum the headline scope ('within' preferred).
    const latest = new Map<string, typeof acTaxRate.$inferSelect>();
    for (const r of rates) {
      const k = `${r.taxCodeId}:${r.scope}:${r.component}`;
      if (!latest.has(k)) latest.set(k, r);
    }

    return {
      ...page,
      rows: rows.map((row) => {
        const forCode = [...latest.values()].filter(
          (r) => r.taxCodeId === row.id,
        );
        const within = forCode.filter((r) => r.scope === 'within');
        const chosen = within.length > 0 ? within : forCode;
        const ratePercent =
          chosen.length > 0
            ? chosen.reduce((s, r) => s + r.rateBp, 0) / 100
            : null;
        return { ...row, ratePercent };
      }),
    };
  }
}
