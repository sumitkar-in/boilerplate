import { AdvancePaymentService } from './advance-payment.service';
import { AdvancePaymentDto } from './dto/advance-payment.dto';
import { AdvanceRefundService } from './advance-refund.service';
import { RefundAdvanceDto } from './dto/advance-refund.dto';
import { ProvisionDto } from './dto/receivable-care.dto';
import { ProvisionService } from './provision.service';
import { WriteOffDto } from './dto/write-off.dto';
import { VoucherDraftsService } from './voucher-drafts.service';
import { WriteOffsService } from './write-offs.service';
import { Body, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AllocationsService } from './allocations.service';
import { BillSettlementService } from './bill-settlement.service';
import { SettleBillDto } from './dto/bill-settle.dto';
import {
  AllocateDto,
  AutoAllocateDto,
  ReverseAllocationDto,
} from './dto/allocation.dto';
import { SettlementsQueryDto } from './dto/bills-query.dto';

/**
 * Matching receipts and payments against bills. Reading is open to anyone who can read bills; changing
 * allocations needs `accounting:bills:update` (admins by default).
 */
@TenantModuleController('accounting', 'accounting')
export class AllocationsController {
  constructor(
    private readonly allocations: AllocationsService,
    private readonly settlement: BillSettlementService,
    private readonly refunds: AdvanceRefundService,
    private readonly advancePayments: AdvancePaymentService,
    private readonly drafts: VoucherDraftsService,
    private readonly writeOffs: WriteOffsService,
    private readonly provision: ProvisionService,
  ) {}

  @Get('settlements')
  @Permissions('accounting:bills:read')
  @ApiOkResponse({
    description:
      'Receipts and payments on party ledgers with the unapplied amount of each, paged on the server.',
  })
  settlements(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: SettlementsQueryDto,
  ) {
    return this.allocations.settlements(tenant, q);
  }

  @Get('bills/:id/allocations')
  @Permissions('accounting:bills:read')
  @ApiOkResponse({
    description:
      'The allocations of a bill, each with whether it was undone (reversedAt) and whether Undo is offered.',
  })
  forBill(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.allocations.forBill(tenant, id);
  }

  @Post('bills/:id/settle')
  @Permissions('accounting:bills:update', 'accounting:vouchers:create')
  @ApiCreatedResponse({
    description:
      'Posts a receipt or payment for this bill and allocates it, together.',
  })
  settle(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SettleBillDto,
  ) {
    return this.settlement.settle(tenant, id, dto);
  }

  @Post('advances/payment')
  @Permissions('accounting:vouchers:create', 'accounting:bills:update')
  @ApiCreatedResponse({
    description: 'Pays a supplier ahead of a bill, deducting TDS.',
  })
  payAhead(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: AdvancePaymentDto,
  ) {
    return this.advancePayments.pay(tenant, dto);
  }

  @Post('advances/refund')
  @Permissions('accounting:bills:update', 'accounting:vouchers:create')
  @ApiCreatedResponse({
    description: 'Posts the refund of an advance and closes it, together.',
  })
  refund(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: RefundAdvanceDto,
  ) {
    return this.refunds.refund(tenant, dto);
  }

  @Get('receivables-provision')
  @Permissions('accounting:bills:read')
  @ApiOkResponse({
    description: 'The bad debt provision called for as of a date.',
  })
  provisionPreview(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: ProvisionDto,
  ) {
    return this.provision.preview(tenant, query.asOf);
  }

  @Post('receivables-provision')
  @Permissions('accounting:voucher-drafts:create')
  @ApiCreatedResponse({ description: 'Drafts the journal for the difference.' })
  bookProvision(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: ProvisionDto,
  ) {
    return this.provision.book(tenant, dto.asOf);
  }

  @Post('bills/:id/write-off')
  @Permissions('accounting:vouchers:create', 'accounting:voucher-drafts:update')
  @ApiCreatedResponse({
    description: 'Raises a write-off of this bill and sends it for approval.',
  })
  async writeOff(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: WriteOffDto,
  ) {
    return this.drafts.raise(tenant, {
      kind: 'write_off',
      idempotencyKey: dto.idempotencyKey,
      date: dto.date,
      narration: dto.narration,
      document: {
        type: 'write_off',
        billId: id,
        amountMinor: dto.amountMinor,
        expenseLedgerId: await this.writeOffs.ledgerFor(
          tenant,
          dto.expenseLedgerId,
        ),
      },
    });
  }

  @Post('bills/:id/allocate')
  @Permissions('accounting:bills:update')
  @ApiCreatedResponse({
    description: 'Allocates part or all of a settlement line to this bill.',
  })
  allocate(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AllocateDto,
  ) {
    return this.allocations.allocate(tenant, id, dto);
  }

  @Post('settlements/auto-allocate')
  @Permissions('accounting:bills:update')
  @ApiCreatedResponse({
    description:
      "Fills the party's oldest open bills (by due date) from the unapplied amount of a settlement line.",
  })
  autoAllocate(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: AutoAllocateDto,
  ) {
    return this.allocations.autoAllocate(tenant, dto);
  }

  @Post('allocations/:id/reverse')
  @Permissions('accounting:bills:update')
  @ApiCreatedResponse({
    description: 'Undoes an allocation with a mirror row.',
  })
  reverse(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReverseAllocationDto,
  ) {
    return this.allocations.reverse(tenant, id, dto);
  }
}
