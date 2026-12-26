import { BadRequestException, Injectable } from '@nestjs/common';
import { TenantCrudService } from '../../core/common/crud/tenant-crud.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { lnProduct } from './entities/product';

@Injectable()
export class ProductsService extends TenantCrudService<typeof lnProduct> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, lnProduct, 'Product', {
      fields: {
        code: lnProduct.code,
        name: lnProduct.name,
        kind: lnProduct.kind,
        createdAt: lnProduct.createdAt,
      },
      searchFields: ['code', 'name'],
      defaultSort: { field: 'code', direction: 'asc' },
    });
  }

  protected toApi(row: typeof lnProduct.$inferSelect) {
    return {
      ...row,
      maxPrincipalMinor: row.maxPrincipalMinor?.toString() ?? null,
    };
  }

  protected prepare(_tenant: TenantContext, dto: object) {
    const values = { ...dto } as Record<string, unknown>;
    const max = values.maxPrincipalMinor;
    if (typeof max === 'string') {
      if (!values.maxPrincipalCurrency)
        throw new BadRequestException('Say which currency the limit is in');
      values.maxPrincipalMinor = BigInt(max);
    }
    return values;
  }
}
