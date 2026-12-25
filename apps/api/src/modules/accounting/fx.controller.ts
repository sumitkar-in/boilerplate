import { Body, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { FxInvoiceDto, FxSettleDto } from './dto/fx.dto';
import { FxService } from './fx.service';

/** Invoices and payments in a foreign currency, kept on base-currency books (ADR 0129). */
@TenantModuleController('accounting', 'accounting/fx')
export class FxController {
  constructor(private readonly fx: FxService) {}

  @Get('bills')
  @Permissions('accounting:bills:read')
  bills(@CurrentTenant() tenant: TenantContext, @Query() q: ListQueryDto) {
    return this.fx.bills(tenant, q);
  }

  @Post('invoices')
  @Permissions('accounting:vouchers:create')
  invoice(@CurrentTenant() tenant: TenantContext, @Body() dto: FxInvoiceDto) {
    return this.fx.invoice(tenant, dto);
  }

  @Post('bills/:id/settle')
  @Permissions('accounting:vouchers:create', 'accounting:bills:update')
  settle(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: FxSettleDto,
  ) {
    return this.fx.settle(tenant, id, dto);
  }
}
