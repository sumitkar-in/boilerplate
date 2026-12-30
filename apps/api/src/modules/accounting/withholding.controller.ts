import { Body, Get, HttpCode, Post, Query } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  InstallWithholdingDto,
  LastSectionQueryDto,
} from './dto/withholding.dto';
import { WithholdingService } from './withholding.service';

@TenantModuleController('accounting', 'accounting/withholding')
export class WithholdingController {
  constructor(private readonly service: WithholdingService) {}

  @Get('sections')
  @Permissions('accounting:tax-codes:read')
  sections(@CurrentTenant() tenant: TenantContext) {
    return this.service.listSections(tenant);
  }

  @Post('sections/install')
  @HttpCode(201)
  @Permissions('accounting:tax-rates:create')
  install(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: InstallWithholdingDto,
  ) {
    return this.service.install(tenant, dto);
  }

  @Get('last-section')
  @Permissions('accounting:tax-codes:read')
  lastSection(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: LastSectionQueryDto,
  ) {
    return this.service.lastSection(tenant, q.partyId, q.kind);
  }

  @Get('entries')
  @Permissions('accounting:tax-lines:read')
  entries(@CurrentTenant() tenant: TenantContext, @Query() q: ListQueryDto) {
    return this.service.listEntries(tenant, q);
  }
}
