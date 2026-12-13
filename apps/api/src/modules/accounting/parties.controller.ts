import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CreatePartyDto } from './dto/create-party.dto';
import { PartyCreditDto } from './dto/party-credit.dto';
import { QueryPartiesDto } from './dto/query-parties.dto';
import { PartyOpeningDto } from './dto/party-opening.dto';
import { PartyDetailsDto } from './dto/party-details.dto';
import { UpdatePartyDto } from './dto/update-party.dto';
import { PartyCreditService } from './party-credit.service';
import { PartyOpeningService } from './party-opening.service';
import { PartyDetailsService } from './party-details.service';
import { PartiesService } from './parties.service';

@TenantModuleController('accounting', 'accounting/parties')
export class PartiesController {
  constructor(
    private readonly service: PartiesService,
    private readonly details: PartyDetailsService,
    private readonly credit: PartyCreditService,
    private readonly opening: PartyOpeningService,
  ) {}

  @Get()
  @Permissions('accounting:parties:read')
  @ApiOkResponse({
    description:
      'Lists Party records with search, filters, sorting and pagination.',
  })
  findAll(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: QueryPartiesDto,
  ) {
    return this.service.list(tenant, query);
  }

  @Post()
  @Permissions('accounting:parties:create')
  @ApiCreatedResponse({ description: 'Creates a Party.' })
  create(@CurrentTenant() tenant: TenantContext, @Body() dto: CreatePartyDto) {
    return this.service.createFromDto(tenant, dto);
  }

  @Get(':id')
  @Permissions('accounting:parties:read')
  @ApiOkResponse({ description: 'Returns a Party by id.' })
  findOne(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.findOne(tenant, id);
  }

  @Get(':id/details')
  @Permissions('accounting:parties:read')
  @ApiOkResponse({
    description:
      'Registration type and contact details (PII). Empty values when none were saved.',
  })
  getDetails(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.details.get(tenant, id);
  }

  @Get(':id/tax-id-history')
  @Permissions('accounting:parties:read')
  @ApiOkResponse({
    description:
      'Changes of the tax id (PII), newest first. The first row holds the value the party was created with.',
  })
  taxIdHistory(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.taxIdHistory(tenant, id);
  }

  @Get(':id/credit')
  @Permissions('accounting:parties:read')
  @ApiOkResponse({
    description:
      'Credit limit (minor units, base currency) and credit days. Nulls when none are set.',
  })
  getCredit(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.credit.get(tenant, id);
  }

  @Put(':id/credit')
  @Permissions('accounting:parties:update')
  @ApiOkResponse({
    description:
      'Sets the credit limit and credit days. The limit only warns on a sales invoice; credit days default the due date.',
  })
  putCredit(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PartyCreditDto,
  ) {
    return this.credit.put(tenant, id, dto);
  }

  @Post(':id/opening-balance')
  @Permissions('accounting:vouchers:create')
  @ApiCreatedResponse({
    description:
      "Posts the party's balance at the start of the books as a dated opening voucher against the opening-balance ledger. One per party; correct it by reversing the voucher.",
  })
  postOpening(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PartyOpeningDto,
  ) {
    return this.opening.post(tenant, id, dto);
  }

  @Put(':id/details')
  @Permissions('accounting:parties:update')
  @ApiOkResponse({
    description:
      'Sets registration type and contact details. The type is checked against the tax id and jurisdiction.',
  })
  putDetails(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PartyDetailsDto,
  ) {
    return this.details.put(tenant, id, dto);
  }

  @Patch(':id')
  @Permissions('accounting:parties:update')
  @ApiOkResponse({ description: 'Updates a Party.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePartyDto,
  ) {
    return this.service.updateFromDto(tenant, id, dto);
  }

  @Delete(':id')
  @Permissions('accounting:parties:delete')
  @ApiOkResponse({ description: 'Deletes a Party.' })
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.remove(tenant, id);
  }
}
