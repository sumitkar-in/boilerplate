import { CashiersService } from './cashiers.service';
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
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  CreatePaymentModeDto,
  CashierReportQueryDto,
  DayReportQueryDto,
  UpdatePaymentModeDto,
  UpdateRetailSettingsDto,
} from './dto/retail.dto';
import { RetailSettingsService } from './settings.service';

/** Retail settings, the payment modes and the day report. */
@TenantModuleController('retail', 'retail')
export class RetailController {
  constructor(
    private readonly settings: RetailSettingsService,
    private readonly cashiers: CashiersService,
  ) {}

  @Get('settings')
  @Permissions('retail:settings:read')
  getSettings(@CurrentTenant() t: TenantContext) {
    return this.settings.get(t);
  }

  @Put('settings')
  @Permissions('retail:settings:update')
  updateSettings(
    @CurrentTenant() t: TenantContext,
    @Body() dto: UpdateRetailSettingsDto,
  ) {
    return this.settings.update(t, dto);
  }

  @Get('payment-modes')
  @Permissions('retail:settings:read')
  modes(@CurrentTenant() t: TenantContext) {
    return this.settings.listModes(t);
  }

  @Post('payment-modes')
  @Permissions('retail:settings:create')
  createMode(
    @CurrentTenant() t: TenantContext,
    @Body() dto: CreatePaymentModeDto,
  ) {
    return this.settings.createMode(t, dto);
  }

  @Patch('payment-modes/:id')
  @Permissions('retail:settings:update')
  updateMode(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePaymentModeDto,
  ) {
    return this.settings.updateMode(t, id, dto);
  }

  @Get('reports/cashiers')
  @Permissions('retail:reports:read')
  cashierReport(
    @CurrentTenant() t: TenantContext,
    @Query() q: CashierReportQueryDto,
  ) {
    return this.cashiers.report(t, q.from, q.to);
  }

  @Get('reports/day')
  @Permissions('retail:reports:read')
  day(@CurrentTenant() t: TenantContext, @Query() q: DayReportQueryDto) {
    return this.settings.dayReport(t, q.date);
  }
}
