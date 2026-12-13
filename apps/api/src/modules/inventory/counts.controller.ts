import {
  Body,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CountsService } from './counts.service';
import { CountLinesDto, CreateCountSheetDto } from './dto/stock.dto';

/** Stock check: count sheets, their variances, and the adjustment they post. */
@TenantModuleController('inventory', 'inventory/counts')
export class CountsController {
  constructor(private readonly service: CountsService) {}

  @Get()
  @Permissions('inventory:documents:read')
  list(@CurrentTenant() tenant: TenantContext, @Query() q: ListQueryDto) {
    return this.service.list(tenant, q);
  }

  @Post()
  @Permissions('inventory:documents:create')
  create(@CurrentTenant() t: TenantContext, @Body() dto: CreateCountSheetDto) {
    return this.service.create(t, dto);
  }

  @Get(':id')
  @Permissions('inventory:documents:read')
  get(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.get(t, id);
  }

  @Put(':id/lines')
  @Permissions('inventory:documents:create')
  lines(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CountLinesDto,
  ) {
    return this.service.putLines(t, id, dto);
  }

  @Post(':id/refresh')
  @HttpCode(200)
  @Permissions('inventory:documents:create')
  refresh(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.refresh(t, id);
  }

  @Post(':id/post')
  @HttpCode(200)
  @Permissions('inventory:documents:create')
  post(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.post(t, id);
  }

  @Delete(':id')
  @Permissions('inventory:documents:create')
  remove(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(t, id);
  }
}
