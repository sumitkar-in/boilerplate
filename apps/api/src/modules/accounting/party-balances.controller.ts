import { Get, Query } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { PartyBalanceQueryDto } from './dto/party-balance-query.dto';
import { PartyBalancesService } from './party-balances.service';

@TenantModuleController('accounting', 'accounting')
export class PartyBalancesController {
  constructor(private readonly balances: PartyBalancesService) {}

  @Get('receivables')
  @Permissions('accounting:reports:read')
  receivables(
    @CurrentTenant() t: TenantContext,
    @Query() q: PartyBalanceQueryDto,
  ) {
    return this.balances.parties(t, 'receivable', q);
  }

  @Get('receivables/bills')
  @Permissions('accounting:reports:read')
  receivableBills(
    @CurrentTenant() t: TenantContext,
    @Query() q: PartyBalanceQueryDto,
  ) {
    return this.balances.bills(t, 'receivable', q);
  }

  @Get('payables')
  @Permissions('accounting:reports:read')
  payables(
    @CurrentTenant() t: TenantContext,
    @Query() q: PartyBalanceQueryDto,
  ) {
    return this.balances.parties(t, 'payable', q);
  }

  @Get('payables/bills')
  @Permissions('accounting:reports:read')
  payableBills(
    @CurrentTenant() t: TenantContext,
    @Query() q: PartyBalanceQueryDto,
  ) {
    return this.balances.bills(t, 'payable', q);
  }
}
