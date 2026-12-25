import { Body, Get, HttpCode, Param, Post } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { LockPeriodDto, ReopenPeriodDto } from './dto/attendance.dto';
import { AttendancePeriodsService } from './periods.service';

@TenantModuleController('attendance')
export class PeriodsController {
  constructor(private readonly periods: AttendancePeriodsService) {}

  @Get('periods')
  @Permissions('attendance:periods:read')
  list(@CurrentTenant() t: TenantContext) {
    return this.periods.list(t);
  }

  @Post('periods')
  @Permissions('attendance:periods:create')
  lock(@CurrentTenant() t: TenantContext, @Body() dto: LockPeriodDto) {
    return this.periods.lock(
      t,
      dto.month,
      dto.acceptMissingPunches,
      dto.acceptUnpaidOvertime,
    );
  }

  @Post('periods/:month/reopen')
  @HttpCode(200)
  @Permissions('attendance:periods:update')
  reopen(
    @CurrentTenant() t: TenantContext,
    @Param('month') month: string,
    @Body() dto: ReopenPeriodDto,
  ) {
    return this.periods.reopen(t, month, dto.reason);
  }
}
