import { Get } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { ApprovalCentreService } from './approval-centre.service';

@TenantModuleController('accounting', 'accounting/approvals')
export class ApprovalCentreController {
  constructor(private readonly centre: ApprovalCentreService) {}

  /** A member sees only drafts and settings they may read; deciding stays on each item's own route. */
  @Get()
  @Permissions('accounting:voucher-drafts:read', 'accounting:periods:read')
  pending(@CurrentTenant() t: TenantContext) {
    return this.centre.pending(t);
  }
}
