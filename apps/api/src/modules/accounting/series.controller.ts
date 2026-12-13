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
import { CreateSeriesDto } from './dto/create-series.dto';
import { UpdateSeriesDto } from './dto/update-series.dto';
import { SeriesService } from './series.service';

@TenantModuleController('accounting', 'accounting/series')
export class SeriesController {
  constructor(private readonly service: SeriesService) {}

  @Get()
  @Permissions('accounting:voucher-types:read')
  @ApiOkResponse({
    description:
      'Lists Series records with search, filters, sorting and pagination.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.service.findAll(tenant, query);
  }

  @Get(':id/preview')
  @Permissions('accounting:voucher-types:read')
  @ApiOkResponse({
    description:
      'Shows the number the next voucher dated `date` (YYYY-MM-DD) would get. Does not consume it.',
  })
  preview(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('date') date: string,
  ) {
    return this.service.preview(tenant, id, date);
  }

  @Post()
  @Permissions('accounting:voucher-types:create')
  @ApiCreatedResponse({ description: 'Creates a Series.' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: CreateSeriesDto) {
    return this.service.createFromDto(tenant, dto);
  }

  @Get(':id')
  @Permissions('accounting:voucher-types:read')
  @ApiOkResponse({ description: 'Returns a Series by id.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions('accounting:voucher-types:update')
  @ApiOkResponse({ description: 'Updates a Series.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSeriesDto,
  ) {
    return this.service.updateFromDto(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('accounting:voucher-types:delete')
  @ApiOkResponse({ description: 'Deletes a Series.' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }
}
