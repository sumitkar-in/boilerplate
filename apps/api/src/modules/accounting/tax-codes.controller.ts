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
import { CreateTaxCodeDto, UpdateTaxCodeDto } from './dto/tax.dto';
import { TaxCodesService } from './tax-codes.service';

@TenantModuleController('accounting', 'accounting/tax-codes')
export class TaxCodesController {
  constructor(private readonly service: TaxCodesService) {}

  @Get()
  @Permissions('accounting:tax-codes:read')
  @ApiOkResponse({
    description:
      'Lists Tax Code records with search, filters, sorting and pagination.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.service.findAll(tenant, query);
  }

  @Post()
  @Permissions('accounting:tax-codes:create')
  @ApiCreatedResponse({ description: 'Creates a Tax Code.' })
  create(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateTaxCodeDto,
  ) {
    return this.service.createFromDto(tenant, dto);
  }

  @Get(':id')
  @Permissions('accounting:tax-codes:read')
  @ApiOkResponse({ description: 'Returns a Tax Code by id.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions('accounting:tax-codes:update')
  @ApiOkResponse({ description: 'Updates a Tax Code.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTaxCodeDto,
  ) {
    return this.service.updateFromDto(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('accounting:tax-codes:delete')
  @ApiOkResponse({ description: 'Deletes a Tax Code.' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }
}
