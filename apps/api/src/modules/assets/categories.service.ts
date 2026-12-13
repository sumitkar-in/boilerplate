import { BadRequestException, Injectable } from '@nestjs/common';
import { TenantCrudService } from '../../core/common/crud/tenant-crud.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { CreateCategoryDto } from './dto/create-category.dto';
import { assetsCategory } from './entities/category';

@Injectable()
export class CategoriesService extends TenantCrudService<
  typeof assetsCategory
> {
  constructor(tenantDb: TenantDbService) {
    super(tenantDb, assetsCategory, 'Category', {
      fields: {
        code: assetsCategory.code,
        name: assetsCategory.name,
        method: assetsCategory.method,
        createdAt: assetsCategory.createdAt,
      },
      searchFields: ['code', 'name'],
      defaultSort: { field: 'code', direction: 'asc' },
    });
  }

  /** A method needs its own data: a life for straight line, a yearly rate for written down value. */
  private check(dto: Partial<CreateCategoryDto>) {
    if (dto.method === 'slm' && !dto.usefulLifeMonths)
      throw new BadRequestException('Straight line needs a life in months');
    if (dto.method === 'wdv' && !dto.rateBp)
      throw new BadRequestException('Written down value needs a yearly rate');
  }

  override createFromDto(tenant: TenantContext, dto: object) {
    this.check(dto);
    return super.createFromDto(tenant, dto);
  }

  override updateFromDto(tenant: TenantContext, id: string, dto: object) {
    this.check(dto);
    return super.updateFromDto(tenant, id, dto);
  }
}
