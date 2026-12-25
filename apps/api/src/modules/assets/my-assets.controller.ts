import { Get, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { MyAssetsService } from './my-assets.service';

const OWN =
  "Acts only on assets held by the employee linked to the caller's login";

// Registered before AssetsController, so that `mine` is not read as an asset id.
@TenantModuleController('assets', 'assets/mine')
export class MyAssetsController {
  constructor(private readonly mine: MyAssetsService) {}

  @Get()
  @SharedAccess(OWN)
  list(@CurrentTenant() t: TenantContext) {
    return this.mine.list(t);
  }

  @Post(':id/acknowledge')
  @SharedAccess(OWN)
  acknowledge(
    @CurrentTenant() t: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.mine.acknowledge(t, id);
  }
}
