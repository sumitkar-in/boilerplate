import { Body, Get, Param, ParseUUIDPipe, Post, Put } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  CreateLinkDto,
  GatewayAccountDto,
  UpiIntentDto,
} from './dto/payment.dto';
import { GatewayAccountsService } from './gateway-accounts.service';
import { PaymentLinksService } from './payment-links.service';
import { UpiService } from './upi.service';

@TenantModuleController('retail', 'retail/payments')
export class PaymentsController {
  constructor(
    private readonly upi: UpiService,
    private readonly accounts: GatewayAccountsService,
    private readonly links: PaymentLinksService,
  ) {}

  @Post('upi-intent')
  @Permissions('retail:bills:create')
  intent(@CurrentTenant() t: TenantContext, @Body() dto: UpiIntentDto) {
    return this.upi.intent(t, dto);
  }

  @Get('gateway')
  @Permissions('retail:settings:read')
  gateway(@CurrentTenant() t: TenantContext) {
    return this.accounts.list(t);
  }

  @Put('gateway')
  @Permissions('retail:settings:update')
  saveGateway(
    @CurrentTenant() t: TenantContext,
    @Body() dto: GatewayAccountDto,
  ) {
    return this.accounts.save(t, dto);
  }

  @Get('bills/:billId')
  @Permissions('retail:bills:read')
  ofBill(
    @CurrentTenant() t: TenantContext,
    @Param('billId', ParseUUIDPipe) billId: string,
  ) {
    return this.links.summary(t, billId);
  }

  @Post('links')
  @Permissions('retail:bills:create')
  create(@CurrentTenant() t: TenantContext, @Body() dto: CreateLinkDto) {
    return this.links.create(t, dto.billId);
  }

  @Post('links/:id/check')
  @Permissions('retail:bills:create')
  check(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.links.check(t, id);
  }

  @Post('links/:id/dismiss')
  @Permissions('retail:bills:create')
  dismiss(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.links.dismiss(t, id);
  }
}
