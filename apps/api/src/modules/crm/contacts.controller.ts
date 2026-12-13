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
import { CreateContactDto } from './dto/create-contact.dto';
import { UpdateContactDto } from './dto/update-contact.dto';
import { ContactsService } from './contacts.service';

@TenantModuleController('crm', 'crm/contacts')
export class ContactsController {
  constructor(private readonly service: ContactsService) {}

  @Get()
  @Permissions('crm:contacts:read')
  @ApiOkResponse({
    description: 'Lists contacts with search, filters, sorting and pagination.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.service.findAll(tenant, query);
  }

  @Post()
  @Permissions('crm:contacts:create')
  @ApiCreatedResponse({ description: 'Creates a contact.' })
  create(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateContactDto,
  ) {
    return this.service.createFromDto(tenant, dto);
  }

  @Get(':id')
  @Permissions('crm:contacts:read')
  @ApiOkResponse({ description: 'Returns a contact by id.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions('crm:contacts:update')
  @ApiOkResponse({ description: 'Updates a contact.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateContactDto,
  ) {
    return this.service.updateFromDto(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('crm:contacts:delete')
  @ApiOkResponse({ description: 'Deletes a contact.' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }
}
