import {
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
import { AuditLogService } from '../../core/common/audit-log.service';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { Roles } from '../../core/common/decorators/roles.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import { RolesGuard } from '../../core/common/guards/roles.guard';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { AccountingAuditDto } from './dto/accounting-audit.dto';
import { IntegrationService } from './integration.service';

@TenantModuleController('accounting', 'accounting')
export class IntegrationController {
  constructor(
    private readonly service: IntegrationService,
    private readonly audit: AuditLogService,
  ) {}

  @Get('integration')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({ description: 'Missing set-up and failed events.' })
  status(@CurrentTenant() tenant: TenantContext) {
    return this.service.status(tenant);
  }

  @Post('integration/events/:id/retry')
  @HttpCode(200)
  @Permissions('accounting:ledgers:update')
  @ApiOkResponse({ description: 'Queues a given-up event again.' })
  retry(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.service.retry(tenant, id);
  }

  @Get('audit')
  @UseGuards(RolesGuard)
  @Roles('owner', 'admin')
  @Permissions('accounting:reports:read')
  @ApiOkResponse({ description: "Accounting's rows of the audit trail." })
  async trail(
    @CurrentTenant() tenant: TenantContext,
    @Query() q: AccountingAuditDto,
  ) {
    const page = await this.audit.page(tenant.tenantId, {
      ...q,
      moduleKey: 'accounting',
    });
    return { ...page, rows: page.rows.map(withoutDetail) };
  }
}

/** No IP address, browser or raw error text in this view. */
function withoutDetail<T extends { metadata: unknown }>(row: T) {
  const {
    ip: _ip,
    userAgent: _agent,
    status: _status,
    requestId: _request,
    ...metadata
  } = (row.metadata ?? {}) as Record<string, unknown>;
  return { ...row, metadata };
}
