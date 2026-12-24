import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  CreateSubCategoryDto,
  UpdateSubCategoryDto,
} from './dto/sub-categories.dto';
import { SubCategoriesService } from './sub-categories.service';

@TenantModuleController('assets', 'assets/sub-categories')
export class SubCategoriesController {
  constructor(private readonly service: SubCategoriesService) {}

  @Get()
  @Permissions('assets:categories:read')
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query('categoryId') categoryId?: string,
  ) {
    return this.service.findAll(tenant, categoryId);
  }

  @Post()
  @Permissions('assets:categories:create')
  create(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateSubCategoryDto,
  ) {
    return this.service.create(tenant, dto);
  }

  @Patch(':id')
  @Permissions('assets:categories:update')
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSubCategoryDto,
  ) {
    return this.service.update(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('assets:categories:delete')
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }
}
