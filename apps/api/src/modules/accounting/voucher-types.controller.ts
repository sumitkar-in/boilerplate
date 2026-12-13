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
import { CreateVoucherTypeDto } from './dto/create-voucher-type.dto';
import { UpdateVoucherTypeDto } from './dto/update-voucher-type.dto';
import { VoucherTypesService } from './voucher-types.service';

@TenantModuleController('accounting', 'accounting/voucher-types')
export class VoucherTypesController {
  constructor(private readonly service: VoucherTypesService) {}

  @Get()
  @Permissions('accounting:voucher-types:read')
  @ApiOkResponse({
    description:
      'Lists Voucher Type records with search, filters, sorting and pagination.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.service.findAll(tenant, query);
  }

  @Post('seed-default')
  @Permissions('accounting:voucher-types:create')
  @ApiCreatedResponse({
    description:
      'Installs the default voucher types and one default series each. Repeatable.',
  })
  seedDefault(@CurrentTenant() tenant: TenantContext) {
    return this.service.seedDefault(tenant);
  }

  @Post()
  @Permissions('accounting:voucher-types:create')
  @ApiCreatedResponse({ description: 'Creates a Voucher Type.' })
  create(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateVoucherTypeDto,
  ) {
    return this.service.createFromDto(tenant, dto);
  }

  @Get(':id')
  @Permissions('accounting:voucher-types:read')
  @ApiOkResponse({ description: 'Returns a Voucher Type by id.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions('accounting:voucher-types:update')
  @ApiOkResponse({ description: 'Updates a Voucher Type.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateVoucherTypeDto,
  ) {
    return this.service.updateFromDto(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('accounting:voucher-types:delete')
  @ApiOkResponse({ description: 'Deletes a Voucher Type.' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }
}
