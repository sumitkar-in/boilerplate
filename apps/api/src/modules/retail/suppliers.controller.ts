import { Body, Get, Param, ParseUUIDPipe, Put, Query } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { SupplierRemindersDto } from './dto/supplier.dto';
import { SupplierRemindersService } from './supplier-reminders.service';
import { SuppliersService } from './suppliers.service';

@TenantModuleController('retail', 'retail/suppliers')
export class SuppliersController {
  constructor(
    private readonly suppliers: SuppliersService,
    private readonly reminders: SupplierRemindersService,
  ) {}

  @Get()
  @Permissions('retail:purchases:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.suppliers.list(t, q);
  }

  @Get('dues')
  @Permissions('retail:purchases:read')
  dues(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.suppliers.dues(t, q);
  }

  @Get('reminders')
  @Permissions('retail:settings:read')
  getReminders(@CurrentTenant() t: TenantContext) {
    return this.reminders.get(t);
  }

  @Put('reminders')
  @Permissions('retail:settings:update')
  saveReminders(
    @CurrentTenant() t: TenantContext,
    @Body() dto: SupplierRemindersDto,
  ) {
    return this.reminders.save(t, dto);
  }

  @Get(':id/standing')
  @Permissions('retail:purchases:read')
  standing(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.suppliers.standing(t, id);
  }

  @Get(':id/bills')
  @Permissions('retail:purchases:read')
  bills(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ListQueryDto,
  ) {
    return this.suppliers.dues(t, q, id);
  }

  @Get(':id/payments')
  @Permissions('retail:purchases:read')
  payments(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ListQueryDto,
  ) {
    return this.suppliers.payments(t, id, q);
  }
}
