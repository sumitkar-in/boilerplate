import {
  Body,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  CertificateDto,
  ChallanDto,
  IssuedDto,
  PanDto,
  QuarterDto,
} from './dto/withholding-returns.dto';
import { WithholdingReturnsService } from './withholding-returns.service';

@TenantModuleController('accounting', 'accounting/withholding')
export class WithholdingReturnsController {
  constructor(private readonly service: WithholdingReturnsService) {}

  @Get('parties/:id/pan')
  @Permissions('accounting:tax-profiles:read')
  @ApiOkResponse({ description: 'The masked PAN and the payee type.' })
  pan(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.pan(tenant, id);
  }

  @Put('parties/:id/pan')
  @Permissions('accounting:tax-profiles:update')
  @ApiOkResponse({ description: 'Seals the PAN; only the mask comes back.' })
  setPan(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PanDto,
  ) {
    return this.service.setPan(tenant, id, dto.pan);
  }

  @Get('certificates')
  @Permissions('accounting:tax-lines:read')
  @ApiOkResponse({ description: 'Lower-rate certificates.' })
  certificates(@CurrentTenant() tenant: TenantContext) {
    return this.service.listCertificates(tenant);
  }

  @Post('certificates')
  @Permissions('accounting:tax-settings:update')
  @ApiCreatedResponse({ description: 'A lower rate up to a limit.' })
  addCertificate(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: CertificateDto,
  ) {
    return this.service.addCertificate(tenant, dto);
  }

  @Post('challans')
  @Permissions('accounting:voucher-drafts:create')
  @ApiCreatedResponse({ description: 'Pays deductions with a journal.' })
  addChallan(@CurrentTenant() tenant: TenantContext, @Body() dto: ChallanDto) {
    return this.service.addChallan(tenant, dto);
  }

  @Get('returns')
  @Permissions('accounting:tax-lines:read')
  @ApiOkResponse({ description: "A quarter's deductions with masked PANs." })
  quarter(@CurrentTenant() tenant: TenantContext, @Query() q: QuarterDto) {
    return this.service.quarter(tenant, q);
  }

  @Put('issued')
  @Permissions('accounting:tax-settings:update')
  @ApiOkResponse({ description: 'Records a certificate given to a payee.' })
  issued(@CurrentTenant() tenant: TenantContext, @Body() dto: IssuedDto) {
    return this.service.markIssued(tenant, dto);
  }
}
