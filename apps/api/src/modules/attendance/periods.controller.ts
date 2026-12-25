import {
  Body,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  LockPeriodDto,
  LockPersonDto,
  ReopenPeriodDto,
} from './dto/attendance.dto';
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

  /** Freezes one leaver's days so they can be settled before the month ends. */
  @Post('periods/:month/people/:employeeId')
  @Permissions('attendance:periods:create')
  lockPerson(
    @CurrentTenant() t: TenantContext,
    @Param('month') month: string,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body() dto: LockPersonDto,
  ) {
    return this.periods.lock(
      t,
      month,
      dto.acceptMissingPunches,
      dto.acceptUnpaidOvertime,
      { employeeId, upTo: dto.upTo },
    );
  }

  @Post('periods/:month/people/:employeeId/reopen')
  @HttpCode(200)
  @Permissions('attendance:periods:update')
  reopenPerson(
    @CurrentTenant() t: TenantContext,
    @Param('month') month: string,
    @Param('employeeId', ParseUUIDPipe) employeeId: string,
    @Body() dto: ReopenPeriodDto,
  ) {
    return this.periods.reopenPerson(t, month, employeeId, dto.reason);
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
