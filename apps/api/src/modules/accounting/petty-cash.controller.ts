import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  CashCountDto,
  PettyCashDto,
  ReplenishDto,
  UpdatePettyCashDto,
} from './dto/petty-cash.dto';
import { PettyCashService } from './petty-cash.service';

@TenantModuleController('accounting', 'accounting/petty-cash')
export class PettyCashController {
  constructor(private readonly petty: PettyCashService) {}

  @Get()
  @Permissions('accounting:voucher-drafts:read', 'accounting:reports:read')
  @ApiOkResponse({ description: 'Boxes with their book balance.' })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.petty.findAll(tenant, query);
  }

  @Post()
  @Permissions('accounting:ledgers:create')
  @ApiCreatedResponse({ description: 'Opens a box on a cash ledger.' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: PettyCashDto) {
    return this.petty.create(tenant, dto);
  }

  @Patch(':id')
  @Permissions('accounting:ledgers:update')
  @ApiOkResponse({ description: 'Changes the float or closes the box.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePettyCashDto,
  ) {
    return this.petty.update(tenant, id, dto);
  }

  @Post(':id/replenish')
  @HttpCode(200)
  @Permissions('accounting:voucher-drafts:create', 'accounting:vouchers:create')
  @ApiOkResponse({ description: 'Tops the box up by a contra.' })
  replenish(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplenishDto,
  ) {
    return this.petty.replenish(tenant, id, dto);
  }

  @Post(':id/count')
  @HttpCode(200)
  @Permissions('accounting:voucher-drafts:create', 'accounting:vouchers:create')
  @ApiOkResponse({ description: 'Records a count and books any difference.' })
  count(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CashCountDto,
  ) {
    return this.petty.count(tenant, id, dto);
  }

  @Get(':id/counts')
  @Permissions('accounting:voucher-drafts:read')
  @ApiOkResponse({ description: 'The latest counts.' })
  counts(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.petty.counts(tenant, id);
  }
}
