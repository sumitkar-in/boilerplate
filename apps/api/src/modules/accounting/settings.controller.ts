import { BankMatchingDto } from './dto/bank-matching.dto';
import { ReceivableCareDto } from './dto/receivable-care.dto';
import { ProvisionService } from './provision.service';
import { DefaultsService } from './defaults.service';
import { DefaultsDto, PrintSettingsDto } from './dto/defaults.dto';
import { Body, Get, Put } from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { DraftApprovalDto } from './dto/draft-approval.dto';
import { DraftApprovalService } from './draft-approval.service';
import { SetBaseCurrencyDto } from './dto/post-voucher.dto';
import {
  AgeingEdgesDto,
  PartyControlDto,
  SystemLedgersDto,
} from './dto/settings-maps.dto';
import { AccountingSettingsService } from './settings.service';

// Governed by the periods permissions: admins configure the books, everyone can read them.
import { BackdatingDto } from './dto/backdating.dto';

@TenantModuleController('accounting', 'accounting/settings')
export class SettingsController {
  constructor(
    private readonly defaults: DefaultsService,
    private readonly settings: AccountingSettingsService,
    private readonly approval: DraftApprovalService,
    private readonly provision: ProvisionService,
  ) {}

  @Get('draft-approval')
  @Permissions('accounting:periods:read')
  @ApiOkResponse({ description: 'Which voucher kinds need approval.' })
  getDraftApproval(@CurrentTenant() tenant: TenantContext) {
    return this.approval.get(tenant);
  }

  @Put('draft-approval')
  @Permissions('accounting:periods:update')
  @ApiOkResponse({
    description:
      'Sets the kinds that need approval. Removing one waits for a second person.',
  })
  putDraftApproval(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: DraftApprovalDto,
  ) {
    return this.approval.put(tenant, dto.kinds);
  }

  @Get()
  @Permissions('accounting:periods:read')
  @ApiOkResponse({ description: 'Accounting settings.' })
  get(@CurrentTenant() tenant: TenantContext) {
    return this.settings.get(tenant);
  }

  @Get('defaults')
  @Permissions('accounting:periods:read')
  getDefaults(@CurrentTenant() tenant: TenantContext) {
    return this.defaults.get(tenant);
  }

  @Get('cash-ledgers')
  @Permissions('accounting:periods:read')
  cashLedgers(@CurrentTenant() tenant: TenantContext) {
    return this.defaults.cashChoices(tenant);
  }

  @Put('defaults')
  @Permissions('accounting:periods:update')
  putDefaults(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: DefaultsDto,
  ) {
    return this.defaults.put(tenant, dto);
  }

  @Put('print')
  @Permissions('accounting:periods:update')
  putPrint(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: PrintSettingsDto,
  ) {
    return this.defaults.putPrint(tenant, dto);
  }

  @Get('maps')
  @Permissions('accounting:periods:read')
  @ApiOkResponse({
    description:
      "Which ledger plays each system role, where each party kind's own ledger goes, and the nature each role needs.",
  })
  maps(@CurrentTenant() tenant: TenantContext) {
    return this.settings.getMaps(tenant);
  }

  @Get('receivable-care')
  @Permissions('accounting:periods:read')
  @ApiOkResponse({ description: 'Provision rates and reminder stages.' })
  getReceivableCare(@CurrentTenant() tenant: TenantContext) {
    return this.provision.getSettings(tenant);
  }

  @Put('receivable-care')
  @Permissions('accounting:periods:update')
  @ApiOkResponse({ description: 'Sets provision rates and reminder stages.' })
  putReceivableCare(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: ReceivableCareDto,
  ) {
    return this.provision.putSettings(tenant, dto);
  }

  @Put('ageing-edges')
  @Permissions('accounting:periods:update')
  @ApiOkResponse({
    description:
      'Sets the ageing bucket edges in days past due; send null to use the default again.',
  })
  putAgeingEdges(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: AgeingEdgesDto,
  ) {
    return this.settings.putAgeingEdges(tenant, dto.edges ?? null);
  }

  @Put('bank-matching')
  @Permissions('accounting:periods:update')
  @ApiOkResponse({ description: 'The window used to suggest matches.' })
  putBankMatching(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: BankMatchingDto,
  ) {
    return this.settings.putBankMatching(tenant, dto.days);
  }

  @Put('backdating')
  @Permissions('accounting:periods:update')
  @ApiOkResponse({ description: 'How far back a voucher may be entered.' })
  putBackdating(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: BackdatingDto,
  ) {
    return this.settings.putBackdating(tenant, dto.days);
  }

  @Put('system-ledgers')
  @Permissions('accounting:periods:update')
  @ApiOkResponse({
    description: 'Maps system roles to ledgers of the right nature.',
  })
  putSystemLedgers(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: SystemLedgersDto,
  ) {
    return this.settings.putSystemLedgers(tenant, dto.entries);
  }

  @Put('party-control')
  @Permissions('accounting:periods:update')
  @ApiOkResponse({
    description:
      'Sets the control group and ledger code template for party ledgers. Applies to parties created afterwards.',
  })
  putPartyControl(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: PartyControlDto,
  ) {
    return this.settings.putPartyControl(tenant, dto.entries);
  }

  @Put('base-currency')
  @Permissions('accounting:periods:update')
  @ApiOkResponse({
    description:
      'Sets the base currency of the books. Locked once a voucher is posted.',
  })
  setBaseCurrency(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: SetBaseCurrencyDto,
  ) {
    return this.settings.setBaseCurrency(tenant, dto.currency);
  }
}
