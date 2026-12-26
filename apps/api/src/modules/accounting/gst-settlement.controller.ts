import { Body, Get, Post, Put, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  GstFilingDto,
  GstPeriodDto,
  GstSettleDto,
} from './dto/gst-settlement.dto';
import { GstSettlementService } from './gst-settlement.service';

@TenantModuleController('accounting', 'accounting/gst')
export class GstSettlementController {
  constructor(private readonly service: GstSettlementService) {}

  @Get('overview')
  @Permissions('accounting:tax-lines:read')
  @ApiOkResponse({
    description: 'Liability, credit, set-off and filing status for a month.',
  })
  overview(@CurrentTenant() tenant: TenantContext, @Query() q: GstPeriodDto) {
    return this.service.overview(tenant, q.period, q.gstin);
  }

  @Post('settlements')
  @Permissions('accounting:voucher-drafts:create')
  @ApiCreatedResponse({ description: 'Sets off the month with a journal.' })
  settle(@CurrentTenant() tenant: TenantContext, @Body() dto: GstSettleDto) {
    return this.service.settle(tenant, dto);
  }

  @Put('filings')
  @Permissions('accounting:tax-settings:update')
  @ApiOkResponse({ description: 'Records that a return was filed.' })
  file(@CurrentTenant() tenant: TenantContext, @Body() dto: GstFilingDto) {
    return this.service.recordFiling(tenant, dto);
  }
}
