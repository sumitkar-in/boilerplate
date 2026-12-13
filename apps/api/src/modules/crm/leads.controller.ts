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
import { CreateLeadDto } from './dto/create-lead.dto';
import { UpdateLeadDto } from './dto/update-lead.dto';
import { LeadsService } from './leads.service';
import { CRM_CONVERT_LEAD_PERMISSION } from '@boilerplate/contracts';
import { ConvertLeadDto } from './dto/convert-lead.dto';

@TenantModuleController('crm', 'crm/leads')
export class LeadsController {
  constructor(private readonly service: LeadsService) {}

  @Get()
  @Permissions('crm:leads:read')
  @ApiOkResponse({
    description: 'Lists leads with search, filters, sorting and pagination.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.service.findAll(tenant, query);
  }

  @Post()
  @Permissions('crm:leads:create')
  @ApiCreatedResponse({ description: 'Creates a lead.' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: CreateLeadDto) {
    return this.service.createFromDto(tenant, dto);
  }

  @Get(':id')
  @Permissions('crm:leads:read')
  @ApiOkResponse({ description: 'Returns a lead by id.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions('crm:leads:update')
  @ApiOkResponse({ description: 'Updates a lead.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateLeadDto,
  ) {
    return this.service.updateFromDto(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('crm:leads:delete')
  @ApiOkResponse({ description: 'Deletes a lead.' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }

  @Post(':id/convert')
  @Permissions(CRM_CONVERT_LEAD_PERMISSION)
  @ApiCreatedResponse({
    description: 'Converts a lead into an account, contact and optional deal.',
  })
  convert(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConvertLeadDto,
  ) {
    return this.service.convert(tenant, id, dto);
  }
}
