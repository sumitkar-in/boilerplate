import { Body, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { ItcQueryDto, ItcReclaimDto, ItcReverseDto } from './dto/itc.dto';
import { ItcService } from './itc.service';

@TenantModuleController('accounting', 'accounting/itc')
export class ItcController {
  constructor(private readonly service: ItcService) {}

  @Get()
  @Permissions('accounting:tax-lines:read')
  @ApiOkResponse({ description: 'Claimable input tax and what was adjusted.' })
  list(@CurrentTenant() tenant: TenantContext, @Query() q: ItcQueryDto) {
    return this.service.list(tenant, q);
  }

  @Post(':taxLineId/reverse')
  @Permissions('accounting:voucher-drafts:create')
  @ApiCreatedResponse({ description: 'Gives back credit with a journal.' })
  reverse(
    @CurrentTenant() tenant: TenantContext,
    @Param('taxLineId', ParseUUIDPipe) id: string,
    @Body() dto: ItcReverseDto,
  ) {
    return this.service.reverse(tenant, id, dto);
  }

  @Post(':taxLineId/reclaim')
  @Permissions('accounting:voucher-drafts:create')
  @ApiCreatedResponse({ description: 'Takes reversed credit again.' })
  reclaim(
    @CurrentTenant() tenant: TenantContext,
    @Param('taxLineId', ParseUUIDPipe) id: string,
    @Body() dto: ItcReclaimDto,
  ) {
    return this.service.reclaim(tenant, id, dto);
  }
}
