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
import { CreateZoneDto, UpdateZoneDto } from './dto/zones.dto';
import { ZonesService } from './zones.service';

@TenantModuleController('assets', 'assets/zones')
export class ZonesController {
  constructor(private readonly service: ZonesService) {}

  @Get()
  @Permissions('assets:assets:read')
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query('branchId') branchId?: string,
  ) {
    return this.service.findAll(tenant, branchId);
  }

  @Post()
  @Permissions('assets:assets:create')
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: CreateZoneDto) {
    return this.service.create(tenant, dto);
  }

  @Patch(':id')
  @Permissions('assets:assets:update')
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateZoneDto,
  ) {
    return this.service.update(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('assets:assets:delete')
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }
}
