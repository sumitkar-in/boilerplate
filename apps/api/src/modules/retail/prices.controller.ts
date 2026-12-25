import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CreatePriceDto } from './dto/customer.dto';
import { PricesService } from './prices.service';

@TenantModuleController('retail', 'retail/prices')
export class PricesController {
  constructor(private readonly prices: PricesService) {}

  @Get()
  @Permissions('retail:settings:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.prices.list(t, q);
  }

  @Post()
  @Permissions('retail:settings:create')
  create(@CurrentTenant() t: TenantContext, @Body() dto: CreatePriceDto) {
    return this.prices.create(t, dto);
  }

  @Delete(':id')
  @Permissions('retail:settings:delete')
  remove(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.prices.remove(t, id);
  }
}
