import { Get, Query } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { DemandQueryDto, UnusualQueryDto } from './dto/insights.dto';
import { InsightsService } from './insights.service';

@TenantModuleController('retail', 'retail/insights')
export class InsightsController {
  constructor(private readonly insights: InsightsService) {}

  @Get('demand')
  @Permissions('retail:reports:read')
  demand(@CurrentTenant() t: TenantContext, @Query() q: DemandQueryDto) {
    return this.insights.demand(t, q, q.date);
  }

  @Get('unusual')
  @Permissions('retail:reports:read')
  unusual(@CurrentTenant() t: TenantContext, @Query() q: UnusualQueryDto) {
    return this.insights.unusual(t, q);
  }
}
