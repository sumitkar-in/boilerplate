import { Body, Post } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { UpiIntentDto } from './dto/payment.dto';
import { UpiService } from './upi.service';

@TenantModuleController('retail', 'retail/payments')
export class PaymentsController {
  constructor(private readonly upi: UpiService) {}

  @Post('upi-intent')
  @Permissions('retail:bills:create')
  intent(@CurrentTenant() t: TenantContext, @Body() dto: UpiIntentDto) {
    return this.upi.intent(t, dto);
  }
}
