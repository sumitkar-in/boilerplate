import { Get, Query } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { RegisterQueryDto } from './dto/register-query.dto';
import { RegistersService } from './registers.service';

@TenantModuleController('accounting', 'accounting/registers')
export class RegistersController {
  constructor(private readonly registers: RegistersService) {}

  @Get('sales')
  @Permissions('accounting:reports:read')
  sales(@CurrentTenant() t: TenantContext, @Query() q: RegisterQueryDto) {
    return this.registers.list(t, 'sales', q);
  }

  @Get('purchase')
  @Permissions('accounting:reports:read')
  purchase(@CurrentTenant() t: TenantContext, @Query() q: RegisterQueryDto) {
    return this.registers.list(t, 'purchase', q);
  }
}
