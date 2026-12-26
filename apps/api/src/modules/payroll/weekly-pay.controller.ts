import { Body, Get, Post, Query } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { PayWeekDto, WeekDto } from './dto/claim.dto';
import { WeeklyPayService } from './weekly-pay.service';

@TenantModuleController('payroll')
export class WeeklyPayController {
  constructor(private readonly weekly: WeeklyPayService) {}

  @Get('weekly')
  @Permissions('payroll:runs:read')
  list(@CurrentTenant() t: TenantContext, @Query() q: WeekDto) {
    return this.weekly.list(t, q.weekStart);
  }

  @Post('weekly')
  @Permissions('payroll:runs:run')
  prepare(@CurrentTenant() t: TenantContext, @Body() dto: WeekDto) {
    return this.weekly.prepare(t, dto);
  }

  @Post('weekly/pay')
  @Permissions('payroll:runs:approve')
  pay(@CurrentTenant() t: TenantContext, @Body() dto: PayWeekDto) {
    return this.weekly.pay(t, dto);
  }
}
