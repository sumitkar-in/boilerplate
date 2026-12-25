import { Body, Get, Put } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { LowStockSettingsDto } from './dto/low-stock.dto';
import { LowStockService } from './low-stock.service';

@TenantModuleController('inventory', 'inventory/low-stock-alerts')
export class LowStockController {
  constructor(private readonly service: LowStockService) {}

  @Get()
  @Permissions('inventory:settings:read')
  settings(@CurrentTenant() t: TenantContext) {
    return this.service.settings(t);
  }

  @Put()
  @Permissions('inventory:settings:update')
  save(@CurrentTenant() t: TenantContext, @Body() dto: LowStockSettingsDto) {
    return this.service.save(t, dto);
  }
}
