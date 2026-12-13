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
import { CreatePipelineDto } from './dto/create-pipeline.dto';
import { UpdatePipelineDto } from './dto/update-pipeline.dto';
import { PipelinesService } from './pipelines.service';

@TenantModuleController('crm', 'crm/pipelines')
export class PipelinesController {
  constructor(private readonly service: PipelinesService) {}

  @Get(':id/board')
  @Permissions('crm:deals:read')
  @ApiOkResponse({
    description:
      'Kanban board: stages with their deals and per-currency totals.',
  })
  board(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.board(tenant, id);
  }

  @Get()
  @Permissions('crm:pipelines:read')
  @ApiOkResponse({
    description:
      'Lists pipelines with search, filters, sorting and pagination.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.service.findAll(tenant, query);
  }

  @Post()
  @Permissions('crm:pipelines:create')
  @ApiCreatedResponse({ description: 'Creates a pipeline.' })
  create(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreatePipelineDto,
  ) {
    return this.service.createFromDto(tenant, dto);
  }

  @Get(':id')
  @Permissions('crm:pipelines:read')
  @ApiOkResponse({ description: 'Returns a pipeline by id.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions('crm:pipelines:update')
  @ApiOkResponse({ description: 'Updates a pipeline.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePipelineDto,
  ) {
    return this.service.updateFromDto(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('crm:pipelines:delete')
  @ApiOkResponse({ description: 'Deletes a pipeline.' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }
}
