import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { GroupOrderDto } from './dto/group-order.dto';
import { CreateGroupDto } from './dto/create-group.dto';
import { UpdateGroupDto } from './dto/update-group.dto';
import { GroupsService } from './groups.service';

@TenantModuleController('accounting', 'accounting/groups')
export class GroupsController {
  constructor(private readonly service: GroupsService) {}

  @Get()
  @Permissions('accounting:groups:read')
  @ApiOkResponse({
    description:
      'Lists Group records with search, filters, sorting and pagination.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.service.findAll(tenant, query);
  }

  @Post()
  @Permissions('accounting:groups:create')
  @ApiCreatedResponse({ description: 'Creates a Group.' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: CreateGroupDto) {
    return this.service.createFromDto(tenant, dto);
  }

  @Put('order')
  @Permissions('accounting:groups:update')
  @ApiOkResponse({ description: 'Orders the groups under one parent.' })
  reorder(@CurrentTenant() tenant: TenantContext, @Body() dto: GroupOrderDto) {
    return this.service.reorder(tenant, dto.ids);
  }

  @Get(':id')
  @Permissions('accounting:groups:read')
  @ApiOkResponse({ description: 'Returns a Group by id.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions('accounting:groups:update')
  @ApiOkResponse({ description: 'Updates a Group.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateGroupDto,
  ) {
    return this.service.updateFromDto(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('accounting:groups:delete')
  @ApiOkResponse({ description: 'Deletes a Group.' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }
}
