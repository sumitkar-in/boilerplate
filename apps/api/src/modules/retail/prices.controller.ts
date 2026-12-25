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
import { CreatePriceDto, EffectivePricesQueryDto } from './dto/customer.dto';
import { PricesService } from './prices.service';

@TenantModuleController('retail', 'retail/prices')
export class PricesController {
  constructor(private readonly prices: PricesService) {}

  @Get()
  @Permissions('retail:settings:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.prices.list(t, q);
  }

  /** What the counter should charge: special prices of a customer, their group or the branch. */
  @Get('effective')
  @Permissions('retail:bills:read')
  effective(
    @CurrentTenant() t: TenantContext,
    @Query() q: EffectivePricesQueryDto,
  ) {
    return this.prices.effective(
      t,
      { partyId: q.partyId, branchId: q.branchId },
      q.itemIds,
      q.date,
    );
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
