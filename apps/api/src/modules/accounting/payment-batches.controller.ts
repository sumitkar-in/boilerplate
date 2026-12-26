import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  ConfirmPaymentBatchDto,
  CreatePaymentBatchDto,
} from './dto/payment-batch.dto';
import { PaymentBatchesService } from './payment-batches.service';

/** Supplier payment batches (ADR 0139). There is no edit and no delete: a batch is cancelled. */
@TenantModuleController('accounting', 'accounting/payment-batches')
export class PaymentBatchesController {
  constructor(private readonly batches: PaymentBatchesService) {}

  @Get()
  @Permissions('accounting:bills:read')
  @ApiOkResponse({ description: 'Lists payment batches.' })
  findAll(@CurrentTenant() t: TenantContext, @Query() query: ListQueryDto) {
    return this.batches.findAll(t, query);
  }

  @Post()
  @Permissions('accounting:vouchers:create')
  @ApiCreatedResponse({ description: 'Raises a batch for approval.' })
  create(
    @CurrentTenant() t: TenantContext,
    @Body() dto: CreatePaymentBatchDto,
  ) {
    return this.batches.create(t, dto);
  }

  @Get(':id')
  @Permissions('accounting:bills:read')
  @ApiOkResponse({ description: 'One batch with its lines.' })
  findOne(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.batches.findOne(t, id);
  }

  @Post(':id/approve')
  @HttpCode(200)
  @Permissions('accounting:vouchers:approve')
  @ApiOkResponse({ description: 'Approves a batch raised by someone else.' })
  approve(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.batches.approve(t, id);
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Permissions('accounting:vouchers:create')
  @ApiOkResponse({ description: 'Cancels a batch that has not been paid.' })
  cancel(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.batches.cancel(t, id);
  }

  @Post(':id/file')
  @HttpCode(200)
  @Permissions('accounting:vouchers:create')
  @ApiOkResponse({ description: 'The CSV to give the bank.' })
  file(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.batches.bankFile(t, id);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @Permissions('accounting:vouchers:create')
  @ApiOkResponse({ description: 'Posts the payments the bank made.' })
  confirm(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ConfirmPaymentBatchDto,
  ) {
    return this.batches.confirm(t, id, dto);
  }
}
