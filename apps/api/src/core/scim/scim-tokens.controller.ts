import { Controller, Delete, Get, Post, UseGuards } from '@nestjs/common';
import { RolesGuard } from '../common/guards/roles.guard';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { CurrentTenant } from '../common/decorators/current-tenant.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import type { TenantContext } from '../tenants/tenant-context';
import { ScimTokenService } from './scim-token.service';

/** Owners connect and disconnect the company's identity provider. */
@ApiTags('SCIM')
@ApiBearerAuth()
@Roles('owner')
@UseGuards(RolesGuard)
@Controller('tenants/scim-token')
export class ScimTokensController {
  constructor(private readonly tokens: ScimTokenService) {}

  @Get()
  status(@CurrentTenant() tenant: TenantContext) {
    return this.tokens.status(tenant);
  }

  @Post()
  issue(@CurrentTenant() tenant: TenantContext) {
    return this.tokens.issue(tenant);
  }

  @Delete()
  revoke(@CurrentTenant() tenant: TenantContext) {
    return this.tokens.revoke(tenant);
  }
}
