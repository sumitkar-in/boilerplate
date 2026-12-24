import {
  Body,
  Get,
  HttpCode,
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
import { CreatePurchaseReturnDto, ReturnPreviewDto } from './dto/returns.dto';
import { PurchaseReturnsService } from './purchase-returns.service';
import { ReturnsService } from './returns.service';

/** Received goods going back to the supplier; each return is its own posted document. */
@TenantModuleController('retail', 'retail/purchase-returns')
export class PurchaseReturnsController {
  constructor(
    private readonly purchases: PurchaseReturnsService,
    private readonly returns: ReturnsService,
  ) {}

  @Get()
  @Permissions('retail:purchases:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.returns.list(t, 'purchase', q);
  }

  @Get('source/:purchaseId')
  @Permissions('retail:purchases:read')
  source(
    @CurrentTenant() t: TenantContext,
    @Param('purchaseId', ParseUUIDPipe) id: string,
  ) {
    return this.purchases.source(t, id);
  }

  @Post('source/:purchaseId/preview')
  @HttpCode(200)
  @Permissions('retail:purchases:read')
  preview(
    @CurrentTenant() t: TenantContext,
    @Param('purchaseId', ParseUUIDPipe) id: string,
    @Body() dto: ReturnPreviewDto,
  ) {
    return this.purchases.preview(t, id, dto.lines);
  }

  @Post('source/:purchaseId')
  @Permissions('retail:purchases:return')
  create(
    @CurrentTenant() t: TenantContext,
    @Param('purchaseId', ParseUUIDPipe) id: string,
    @Body() dto: CreatePurchaseReturnDto,
  ) {
    return this.purchases.create(t, id, dto);
  }

  @Get(':id')
  @Permissions('retail:purchases:read')
  get(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.returns.get(t, 'purchase', id);
  }
}
