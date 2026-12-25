import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { BillsService } from './bills.service';
import { DiscountsService } from './discounts.service';
import { BillPreviewDto } from './dto/retail.dto';

/** Asking for and giving approval of a discount above the limit, each from their own sign-in. */
@TenantModuleController('retail', 'retail/discount-approvals')
export class DiscountsController {
  constructor(
    private readonly bills: BillsService,
    private readonly discounts: DiscountsService,
  ) {}

  @Get()
  @Permissions('retail:bills:approve')
  pending(@CurrentTenant() t: TenantContext) {
    return this.discounts.pending(t);
  }

  @Post()
  @HttpCode(200)
  @Permissions('retail:bills:create')
  ask(@CurrentTenant() t: TenantContext, @Body() dto: BillPreviewDto) {
    return this.bills.askApproval(t, dto);
  }

  @Post(':id/approve')
  @HttpCode(200)
  @Permissions('retail:bills:approve')
  approve(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.discounts.approve(t, id);
  }
}
