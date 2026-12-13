import { Body, Controller, Get, Put, UseGuards } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentTenant } from '../common/decorators/current-tenant.decorator';
import { Permissions } from '../common/decorators/permissions.decorator';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import type { TenantContext } from '../tenants/tenant-context';
import { CompanyProfileService } from './company-profile.service';
import { UpdateCompanyProfileDto } from './dto/company-profile.dto';

/** Not feature-gated: every tenant has one company. Reading follows branch reads; changes are admin only. */
@ApiTags('org')
@ApiBearerAuth()
@ApiSecurity('tenant')
@UseGuards(PermissionsGuard)
@Controller('org/company')
export class CompanyProfileController {
  constructor(private readonly service: CompanyProfileService) {}

  @Get()
  @Permissions('org:branches:read')
  @ApiOkResponse({
    description: 'The company profile (defaults until first saved).',
  })
  get(@CurrentTenant() tenant: TenantContext) {
    return this.service.get(tenant);
  }

  @Put()
  @Permissions('org:company:update')
  @ApiOkResponse({ description: 'Replaces the company profile. Admin only.' })
  update(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: UpdateCompanyProfileDto,
  ) {
    return this.service.update(tenant, dto);
  }
}
