import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  BillStoreOrderDto,
  CreateStoreDto,
  StoreOrderListDto,
  UpdateStoreDto,
} from './dto/store.dto';
import { StoreOrdersService } from './store-orders.service';
import { StoresService } from './stores.service';

@TenantModuleController('retail', 'retail/stores')
export class StoresController {
  constructor(
    private readonly stores: StoresService,
    private readonly orders: StoreOrdersService,
  ) {}

  @Get()
  @Permissions('retail:settings:read')
  list(@CurrentTenant() t: TenantContext) {
    return this.stores.list(t);
  }

  @Post()
  @Permissions('retail:settings:update')
  create(@CurrentTenant() t: TenantContext, @Body() dto: CreateStoreDto) {
    return this.stores.create(t, dto);
  }

  @Patch(':id')
  @Permissions('retail:settings:update')
  update(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStoreDto,
  ) {
    return this.stores.update(t, id, dto);
  }

  @Get('orders')
  @Permissions('retail:bills:read')
  listOrders(@CurrentTenant() t: TenantContext, @Query() q: StoreOrderListDto) {
    return this.orders.list(t, q);
  }

  @Post('orders/:id/bill')
  @HttpCode(200)
  @Permissions('retail:bills:create')
  bill(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: BillStoreOrderDto,
  ) {
    return this.orders.bill(t, id, dto.billDate);
  }

  @Post('orders/:id/ignore')
  @HttpCode(200)
  @Permissions('retail:bills:create')
  ignore(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.orders.ignore(t, id);
  }
}
