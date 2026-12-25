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
import { CreateItemDto } from './dto/create-item.dto';
import { UpdateItemDto } from './dto/update-item.dto';
import { ItemsService } from './items.service';

@TenantModuleController('inventory', 'inventory/items')
export class ItemsController {
  constructor(private readonly service: ItemsService) {}

  @Get()
  @Permissions('inventory:items:read')
  @ApiOkResponse({
    description:
      'Lists Item records with search, filters, sorting and pagination.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ListQueryDto,
  ) {
    return this.service.findAll(tenant, query);
  }

  @Post()
  @Permissions('inventory:items:create')
  @ApiCreatedResponse({ description: 'Creates a Item.' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: CreateItemDto) {
    return this.service.createFromDto(tenant, dto);
  }

  /** The one item with exactly this barcode or SKU, for a scanner. */
  @Get('by-code')
  @Permissions('inventory:items:read')
  byCode(@CurrentTenant() tenant: TenantContext, @Query('code') code: string) {
    return this.service.byCode(tenant, String(code ?? ''));
  }

  @Get(':id')
  @Permissions('inventory:items:read')
  @ApiOkResponse({ description: 'Returns a Item by id.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenant, id);
  }

  @Patch(':id')
  @Permissions('inventory:items:update')
  @ApiOkResponse({ description: 'Updates a Item.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateItemDto,
  ) {
    return this.service.updateFromDto(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('inventory:items:delete')
  @ApiOkResponse({ description: 'Deletes a Item.' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }
}

@TenantModuleController('inventory', 'inventory/item-history')
export class ItemHistoryController {
  constructor(private readonly service: ItemsService) {}

  @Get()
  @Permissions('inventory:items:read')
  @ApiOkResponse({
    description:
      'I-9: Read-only timeline of dated item tax or unit-conversion changes.',
  })
  history(
    @CurrentTenant() tenant: TenantContext,
    @Query('type') type?: 'tax' | 'conversion',
    @Query('itemId') itemId?: string,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
  ) {
    return this.service.history(tenant, {
      type,
      itemId,
      limit: limit ? Number(limit) : undefined,
      offset: offset ? Number(offset) : undefined,
    });
  }
}
