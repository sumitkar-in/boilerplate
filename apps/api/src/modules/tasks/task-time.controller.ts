import {
  Body,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { StopTimerDto, TimesheetWeekDto } from './dto/time.dto';
import { TaskTimersService } from './task-timers.service';
import { TaskTimesheetsService } from './task-timesheets.service';

/** Timers and timesheets. Listed before the tasks controller, so `timer` is not read as a task id. */
@TenantModuleController('tasks')
export class TaskTimeController {
  constructor(
    private readonly timers: TaskTimersService,
    private readonly timesheets: TaskTimesheetsService,
  ) {}

  @Get('timer')
  @Permissions('modules:read')
  current(@CurrentTenant() tenant: TenantContext) {
    return this.timers.current(tenant);
  }

  @Post(':id/timer')
  @Permissions('modules:update')
  start(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.timers.start(tenant, id);
  }

  @Post('timer/stop')
  @Permissions('modules:update')
  stop(@CurrentTenant() tenant: TenantContext, @Body() dto: StopTimerDto) {
    return this.timers.stop(tenant, dto);
  }

  @Delete('timer')
  @Permissions('modules:update')
  discard(@CurrentTenant() tenant: TenantContext) {
    return this.timers.discard(tenant);
  }

  @Get('timesheets')
  @Permissions('modules:read')
  week(
    @CurrentTenant() tenant: TenantContext,
    @Query() query: TimesheetWeekDto,
  ) {
    return this.timesheets.week(tenant, query.week);
  }

  @Get('timesheets/to-approve')
  @Permissions('modules:read')
  toApprove(@CurrentTenant() tenant: TenantContext) {
    return this.timesheets.toApprove(tenant);
  }

  @Post('timesheets')
  @Permissions('modules:update')
  submit(
    @CurrentTenant() tenant: TenantContext,
    @Body() dto: TimesheetWeekDto,
  ) {
    return this.timesheets.submit(tenant, dto.week);
  }
}
