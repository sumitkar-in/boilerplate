import { SalesFactsService } from './sales-facts.service';
import { BranchListQueryDto } from './dto/list.dto';
import {
  Body,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AdvancesService } from './advances.service';
import { BillingService } from './billing.service';
import {
  ActiveDto,
  AdvanceDto,
  ApplyAdvanceDto,
  CouponDto,
  DraftDto,
  SeriesDto,
} from './dto/billing.dto';

/** Numbering series, coupons, held bills and customer advances. */
@TenantModuleController('retail', 'retail')
export class BillingController {
  constructor(
    private readonly sales: SalesFactsService,
    private readonly billing: BillingService,
    private readonly advances: AdvancesService,
  ) {}

  @Get('salespeople')
  @Permissions('retail:bills:create')
  salespeople(@CurrentTenant() t: TenantContext) {
    return this.sales.salespeople(t);
  }

  @Get('series')
  @Permissions('retail:bills:read')
  series(@CurrentTenant() t: TenantContext) {
    return this.billing.listSeries(t);
  }

  @Post('series')
  @Permissions('retail:settings:create')
  createSeries(@CurrentTenant() t: TenantContext, @Body() dto: SeriesDto) {
    return this.billing.createSeries(t, dto);
  }

  @Patch('series/:id')
  @Permissions('retail:settings:update')
  setSeries(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActiveDto,
  ) {
    return this.billing.setSeriesActive(t, id, dto.isActive);
  }

  @Get('coupons')
  @Permissions('retail:settings:read')
  coupons(@CurrentTenant() t: TenantContext) {
    return this.billing.listCoupons(t);
  }

  @Post('coupons')
  @Permissions('retail:settings:create')
  createCoupon(@CurrentTenant() t: TenantContext, @Body() dto: CouponDto) {
    return this.billing.createCoupon(t, dto);
  }

  @Patch('coupons/:id')
  @Permissions('retail:settings:update')
  setCoupon(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ActiveDto,
  ) {
    return this.billing.setCouponActive(t, id, dto.isActive);
  }

  @Get('drafts')
  @Permissions('retail:bills:read')
  drafts(@CurrentTenant() t: TenantContext, @Query() q: ListQueryDto) {
    return this.billing.listDrafts(t, q);
  }

  @Post('drafts')
  @Permissions('retail:bills:create')
  createDraft(@CurrentTenant() t: TenantContext, @Body() dto: DraftDto) {
    return this.billing.saveDraft(t, dto);
  }

  @Get('drafts/:id')
  @Permissions('retail:bills:read')
  draft(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.billing.draft(t, id);
  }

  @Put('drafts/:id')
  @Permissions('retail:bills:create')
  updateDraft(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: DraftDto,
  ) {
    return this.billing.saveDraft(t, dto, id);
  }

  @Delete('drafts/:id')
  @HttpCode(204)
  @Permissions('retail:bills:create')
  removeDraft(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.billing.removeDraft(t, id);
  }

  @Get('advances')
  @Permissions('retail:bills:read')
  listAdvances(
    @CurrentTenant() t: TenantContext,
    @Query() q: BranchListQueryDto,
  ) {
    return this.advances.list(t, q);
  }

  @Post('advances')
  @Permissions('retail:bills:create')
  createAdvance(@CurrentTenant() t: TenantContext, @Body() dto: AdvanceDto) {
    return this.advances.create(t, dto);
  }

  @Get('advances/:id/open-bills')
  @Permissions('retail:bills:read')
  openBills(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.advances.openBills(t, id);
  }

  @Post('advances/:id/apply')
  @HttpCode(200)
  @Permissions('retail:bills:create')
  apply(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApplyAdvanceDto,
  ) {
    return this.advances.apply(t, id, dto);
  }
}
