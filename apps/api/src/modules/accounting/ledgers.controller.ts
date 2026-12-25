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
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CreateLedgerDto } from './dto/create-ledger.dto';
import { UpdateLedgerDto } from './dto/update-ledger.dto';
import { LedgerMergeDto, LedgerOpeningDto } from './dto/ledger-actions.dto';
import { LedgerActionsService } from './ledger-actions.service';
import { LedgersService } from './ledgers.service';

@TenantModuleController('accounting', 'accounting/ledgers')
export class LedgersController {
  constructor(
    private readonly service: LedgersService,
    private readonly actions: LedgerActionsService,
  ) {}

  @Get()
  @Permissions('accounting:ledgers:read')
  @ApiOkResponse({
    description:
      'Lists Ledger records with search, filters, sorting and pagination.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.service.findAll(tenant, query);
  }

  @Post()
  @Permissions('accounting:ledgers:create')
  @ApiCreatedResponse({ description: 'Creates a Ledger.' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: CreateLedgerDto) {
    return this.service.createFromDto(tenant, dto);
  }

  @Get(':id')
  @Permissions('accounting:ledgers:read')
  @ApiOkResponse({ description: 'Returns a Ledger by id.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions('accounting:ledgers:update')
  @ApiOkResponse({ description: 'Updates a Ledger.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLedgerDto,
  ) {
    return this.service.updateFromDto(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('accounting:ledgers:delete')
  @ApiOkResponse({ description: 'Deletes a Ledger.' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }

  @Post(':id/opening-balance')
  @Permissions('accounting:ledgers:update', 'accounting:vouchers:create')
  @ApiCreatedResponse({ description: 'Posts the opening balance, once.' })
  opening(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LedgerOpeningDto,
  ) {
    return this.actions.opening(tenant, id, dto);
  }

  @Post(':id/merge')
  @Permissions('accounting:ledgers:delete', 'accounting:vouchers:create')
  @ApiCreatedResponse({
    description: 'Transfers the balance to another ledger and deactivates.',
  })
  merge(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: LedgerMergeDto,
  ) {
    return this.actions.merge(tenant, id, dto);
  }
}
