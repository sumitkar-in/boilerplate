import { Body, Get, Post, Query } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CompOffService } from './comp-off.service';
import {
  BalanceReportDto,
  CalendarQueryDto,
  CompOffDto,
} from './dto/leave.dto';
import { LeaveOverviewService } from './overview.service';
import { LeaveSetupService } from './setup.service';

const OWN = "Acts only on the employee linked to the caller's login";

@TenantModuleController('leave')
export class LeaveOverviewController {
  constructor(
    private readonly overview: LeaveOverviewService,
    private readonly compOffs: CompOffService,
    private readonly setup: LeaveSetupService,
  ) {}

  @Get('team/calendar')
  @SharedAccess(
    'Shows only the reporting line unless the caller reads all leave',
  )
  calendar(@CurrentTenant() t: TenantContext, @Query() q: CalendarQueryDto) {
    return this.overview.calendar(t, q);
  }

  @Get('reports/balances')
  @Permissions('leave:balances:read')
  balances(@CurrentTenant() t: TenantContext, @Query() q: BalanceReportDto) {
    return this.overview.balanceReport(t, q);
  }

  @Get('me/comp-offs')
  @SharedAccess(OWN)
  myCompOffs(@CurrentTenant() t: TenantContext) {
    return this.compOffs.mine(t);
  }

  @Post('me/comp-offs')
  @SharedAccess(OWN)
  claim(@CurrentTenant() t: TenantContext, @Body() dto: CompOffDto) {
    return this.compOffs.claim(t, dto);
  }

  @Post('types/seed-default')
  @Permissions('leave:types:create')
  seed(@CurrentTenant() t: TenantContext) {
    return this.setup.seedTypes(t);
  }
}
