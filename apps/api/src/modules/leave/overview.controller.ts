import { Body, Get, Param, Post, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { LeaveCsvService } from './leave-csv.service';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { CompOffService } from './comp-off.service';
import {
  BalanceExportDto,
  BalanceReportDto,
  ConflictQueryDto,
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
    private readonly csv: LeaveCsvService,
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

  @Get('team/conflicts')
  @SharedAccess('Answers only for requests of reports unless all leave is read')
  conflicts(@CurrentTenant() t: TenantContext, @Query() q: ConflictQueryDto) {
    return this.overview.conflicts(t, q.ids);
  }

  @Post('reports/balances/export')
  @Permissions('leave:balances:read')
  export(@CurrentTenant() t: TenantContext, @Body() dto: BalanceExportDto) {
    return this.csv.enqueue(t, dto.year);
  }

  @Get('reports/jobs/:jobId')
  @Permissions('leave:balances:read')
  job(@CurrentTenant() t: TenantContext, @Param('jobId') jobId: string) {
    return this.csv.status(t, jobId);
  }

  @Get('reports/jobs/:jobId/download')
  @Permissions('leave:balances:read')
  async download(
    @CurrentTenant() t: TenantContext,
    @Param('jobId') jobId: string,
    @Res() res: Response,
  ) {
    const { buffer, fileName } = await this.csv.download(t, jobId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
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
