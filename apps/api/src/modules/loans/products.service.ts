import { Injectable } from '@nestjs/common';
import { TenantCrudService } from '../../core/common/crud/tenant-crud.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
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
}
