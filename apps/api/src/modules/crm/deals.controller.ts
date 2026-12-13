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
import { CreateDealDto } from './dto/create-deal.dto';
import { UpdateDealDto } from './dto/update-deal.dto';
import { DealsService } from './deals.service';
import { MoveDealDto } from './dto/move-deal.dto';

@TenantModuleController('crm', 'crm/deals')
export class DealsController {
  constructor(private readonly service: DealsService) {}

  @Get()
  @Permissions('crm:deals:read')
  @ApiOkResponse({
    description: 'Lists deals with search, filters, sorting and pagination.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.service.findAll(tenant, query);
  }

  @Post()
  @Permissions('crm:deals:create')
  @ApiCreatedResponse({ description: 'Creates a deal.' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: CreateDealDto) {
    return this.service.createFromDto(tenant, dto);
  }

  @Get(':id')
  @Permissions('crm:deals:read')
  @ApiOkResponse({ description: 'Returns a deal by id.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions('crm:deals:update')
  @ApiOkResponse({ description: 'Updates a deal.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateDealDto,
  ) {
    return this.service.updateFromDto(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('crm:deals:delete')
  @ApiOkResponse({ description: 'Deletes a deal.' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }

  @Post(':id/move')
  @Permissions('crm:deals:update')
  @ApiOkResponse({
    description: 'Moves a deal to a stage and position (kanban drag and drop).',
  })
  move(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: MoveDealDto,
  ) {
    return this.service.move(tenant, id, dto);
  }
}
