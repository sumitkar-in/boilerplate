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
import { CreateActivityDto } from './dto/create-activity.dto';
import { UpdateActivityDto } from './dto/update-activity.dto';
import { ActivitiesService } from './activities.service';

@TenantModuleController('crm', 'crm/activities')
export class ActivitiesController {
  constructor(private readonly service: ActivitiesService) {}

  @Get()
  @Permissions('crm:activities:read')
  @ApiOkResponse({
    description:
      'Lists activitys with search, filters, sorting and pagination.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.service.findAll(tenant, query);
  }

  @Post()
  @Permissions('crm:activities:create')
  @ApiCreatedResponse({ description: 'Creates a activity.' })
  create(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateActivityDto,
  ) {
    return this.service.createFromDto(tenant, dto);
  }

  @Get(':id')
  @Permissions('crm:activities:read')
  @ApiOkResponse({ description: 'Returns a activity by id.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions('crm:activities:update')
  @ApiOkResponse({ description: 'Updates a activity.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateActivityDto,
  ) {
    return this.service.updateFromDto(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('crm:activities:delete')
  @ApiOkResponse({ description: 'Deletes a activity.' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }
}
