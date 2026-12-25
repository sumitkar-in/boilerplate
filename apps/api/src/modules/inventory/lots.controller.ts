import {
  Body,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  AvailableLotsQueryDto,
  CreateLotFieldDto,
  LotListQueryDto,
  LotSettingsDto,
  UpdateLotDto,
  UpdateLotFieldDto,
} from './dto/lots.dto';
import { LotsService } from './lots.service';

/** Lots of tracked items. Reads follow the item permissions and changes follow the item update permission. */
@TenantModuleController('inventory', 'inventory/lots')
export class LotsController {
  constructor(private readonly lots: LotsService) {}

  @Get()
  @Permissions('inventory:items:read')
  @ApiOkResponse({ description: 'Lots, newest first, with quantity on hand.' })
  list(@CurrentTenant() t: TenantContext, @Query() q: LotListQueryDto) {
    return this.lots.list(t, q);
  }

  @Get('available')
  @Permissions('inventory:items:read')
  @ApiOkResponse({
    description: 'Lots with stock at a warehouse, earliest expiry first.',
  })
  available(
    @CurrentTenant() t: TenantContext,
    @Query() q: AvailableLotsQueryDto,
  ) {
    return this.lots.available(t, q);
  }

  @Get('fields')
  @Permissions('inventory:items:read')
  fields(@CurrentTenant() t: TenantContext) {
    return this.lots.fields(t);
  }

  @Post('fields')
  @Permissions('inventory:items:update')
  createField(
    @CurrentTenant() t: TenantContext,
    @Body() dto: CreateLotFieldDto,
  ) {
    return this.lots.createField(t, dto);
  }

  @Patch('fields/:id')
  @Permissions('inventory:items:update')
  updateField(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLotFieldDto,
  ) {
    return this.lots.updateField(t, id, dto);
  }

  @Get('settings')
  @Permissions('inventory:settings:read')
  settings(@CurrentTenant() t: TenantContext) {
    return this.lots.settings(t);
  }

  /** Which unit a scanned or typed serial or IMEI is, and where it is now. */
  @Get('lookup')
  @Permissions('inventory:items:read')
  lookup(@CurrentTenant() t: TenantContext, @Query('code') code: string) {
    return this.lots.lookup(t, String(code ?? ''));
  }

  @Get(':id/history')
  @Permissions('inventory:items:read')
  history(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.lots.history(t, id);
  }

  @Put('settings')
  @Permissions('inventory:settings:update')
  setSettings(@CurrentTenant() t: TenantContext, @Body() dto: LotSettingsDto) {
    return this.lots.setSettings(t, dto.nearExpiryDays);
  }

  @Patch(':id')
  @Permissions('inventory:items:update')
  update(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLotDto,
  ) {
    return this.lots.updateLot(t, id, dto);
  }
}
