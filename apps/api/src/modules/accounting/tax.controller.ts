import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  CreateTaxRateDto,
  RetireTaxRateDto,
  PartyTaxProfileDto,
  TaxCreditRulesDto,
  TaxLedgerMapDto,
  TaxPreviewDto,
  TaxSettingsDto,
} from './dto/tax.dto';
import { GstReportDto } from './dto/gst-report.dto';
import { GstReturnsService } from './gst-returns.service';
import { TaxService } from './tax.service';

/** Tax rates (insert-only), settings, party jurisdictions, the sample preset, and a no-posting preview. */
@TenantModuleController('accounting', 'accounting')
export class TaxController {
  constructor(
    private readonly service: TaxService,
    private readonly returns: GstReturnsService,
  ) {}

  @Get('tax/returns')
  @Permissions('accounting:tax-lines:read')
  @ApiOkResponse({
    description: 'GST registers, GSTR-1 and GSTR-3B figures for a period.',
  })
  async gstReport(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: GstReportDto,
  ) {
    const { rows, ...report } = await this.returns.report(tenant, q);
    const { limit = 50, offset = 0 } = q;
    return {
      ...report,
      rows: rows.slice(offset, offset + limit),
      total: rows.length,
      limit,
      offset,
    };
  }

  @Get('tax-rates')
  @Permissions('accounting:tax-rates:read')
  @ApiOkResponse({
    description: 'Rate rows, newest first within each component.',
  })
  listRates(
    @CurrentTenant() tenant: TenantContext,
    @Query('taxCodeId') taxCodeId?: string,
  ) {
    return this.service.listRates(tenant, taxCodeId);
  }

  @Post('tax-rates')
  @Permissions('accounting:tax-rates:create')
  @ApiOkResponse({
    description:
      'Adds a rate that applies from its effective date. Rates are never edited or deleted.',
  })
  createRate(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CreateTaxRateDto,
  ) {
    return this.service.createRate(tenant, dto);
  }

  @Post('tax-rates/retire')
  @HttpCode(200)
  @Permissions('accounting:tax-rates:create')
  @ApiOkResponse({
    description:
      'Ends a component rate from a date. Older documents keep their rate; a later dated rate brings it back.',
  })
  retireRate(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: RetireTaxRateDto,
  ) {
    return this.service.retireRate(tenant, dto);
  }

  @Get('tax/countries')
  @Permissions('accounting:tax-settings:read')
  countries() {
    return this.service.countries();
  }

  @Get('tax/jurisdictions')
  @Permissions('accounting:tax-settings:read')
  jurisdictions(@Query('country') country: string) {
    return this.service.jurisdictions(String(country ?? '').toUpperCase());
  }

  @Get('tax/settings')
  @Permissions('accounting:tax-settings:read')
  getSettings(@CurrentTenant() tenant: TenantContext) {
    return this.service.getSettings(tenant);
  }

  @Put('tax/settings')
  @Permissions('accounting:tax-settings:update')
  putSettings(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: TaxSettingsDto,
  ) {
    return this.service.putSettings(tenant, dto);
  }

  @Get('tax/credit-rules')
  @Permissions('accounting:tax-settings:read')
  getCreditRules(@CurrentTenant() tenant: TenantContext) {
    return this.service.getCreditRules(tenant);
  }

  @Put('tax/credit-rules')
  @Permissions('accounting:tax-settings:update')
  putCreditRules(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: TaxCreditRulesDto,
  ) {
    return this.service.putCreditRules(tenant, dto);
  }

  @Get('tax/ledger-map')
  @Permissions('accounting:tax-settings:read')
  getLedgerMap(@CurrentTenant() tenant: TenantContext) {
    return this.service.getLedgerMap(tenant);
  }

  @Put('tax/ledger-map')
  @Permissions('accounting:tax-settings:update')
  putLedgerMap(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: TaxLedgerMapDto,
  ) {
    return this.service.putLedgerMap(tenant, dto);
  }

  @Get('parties/:id/tax-profile')
  @Permissions('accounting:tax-profiles:read')
  getProfile(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.getProfile(tenant, id);
  }

  @Put('parties/:id/tax-profile')
  @Permissions('accounting:tax-profiles:update')
  putProfile(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PartyTaxProfileDto,
  ) {
    return this.service.putProfile(tenant, id, dto);
  }

  @Get('tax/lines')
  @Permissions('accounting:tax-lines:read')
  @ApiOkResponse({ description: 'The tax lines posted with one voucher.' })
  lines(
    @CurrentTenant() tenant: TenantContext,
    @Query('voucherId', ParseUUIDPipe) voucherId: string,
  ) {
    return this.service.linesOf(tenant, voucherId);
  }

  @Post('tax/presets/install')
  @HttpCode(201)
  @Permissions('accounting:tax-rates:create')
  @ApiOkResponse({
    description:
      'Clones the sample tax pack into this tenant. The values are planning defaults, not verified.',
  })
  install(@CurrentTenant() tenant: TenantContext) {
    return this.service.installPreset(tenant);
  }

  @Post('tax/preview')
  @HttpCode(200)
  @Permissions('accounting:tax-codes:read')
  @ApiOkResponse({
    description: 'Calculates tax for sample lines. Posts nothing.',
  })
  preview(@CurrentTenant() tenant: TenantContext, @Body() dto: TaxPreviewDto) {
    return this.service.preview(tenant, dto);
  }
}
