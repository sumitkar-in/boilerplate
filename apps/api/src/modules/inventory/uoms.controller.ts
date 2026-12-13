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
import { CreateUomDto } from './dto/create-uom.dto';
import { UpdateUomDto } from './dto/update-uom.dto';
import { UomsService } from './uoms.service';

@TenantModuleController('inventory', 'inventory/uoms')
export class UomsController {
  constructor(private readonly service: UomsService) {}

  @Get()
  @Permissions('inventory:uoms:read')
  @ApiOkResponse({
    description:
      'Lists Uom records with search, filters, sorting and pagination.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.service.findAll(tenant, query);
  }

  @Post()
  @Permissions('inventory:uoms:create')
  @ApiCreatedResponse({ description: 'Creates a Uom.' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: CreateUomDto) {
    return this.service.createFromDto(tenant, dto);
  }

  @Get(':id')
  @Permissions('inventory:uoms:read')
  @ApiOkResponse({ description: 'Returns a Uom by id.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions('inventory:uoms:update')
  @ApiOkResponse({ description: 'Updates a Uom.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUomDto,
  ) {
    return this.service.updateFromDto(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('inventory:uoms:delete')
  @ApiOkResponse({ description: 'Deletes a Uom.' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }
}
