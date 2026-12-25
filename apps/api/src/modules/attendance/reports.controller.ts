import { Get, Query } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { DateRangeDto } from './dto/attendance.dto';
import { AttendanceReportsService } from './reports.service';
import { span } from './roster.service';

@TenantModuleController('attendance')
export class ReportsController {
  constructor(private readonly reports: AttendanceReportsService) {}

  @Get('dashboard')
  @Permissions('attendance:days:read')
  today(@CurrentTenant() t: TenantContext) {
    return this.reports.today(t);
  }

  @Get('reports/summary')
  @Permissions('attendance:days:read')
  summary(@CurrentTenant() t: TenantContext, @Query() q: DateRangeDto) {
    span(q.from, q.to);
    return this.reports.summary(t, q.from, q.to);
  }

  @Get('reports/audit')
  @Permissions('attendance:punches:read')
  audit(@CurrentTenant() t: TenantContext, @Query() q: DateRangeDto) {
    span(q.from, q.to);
    return this.reports.audit(t, q.employeeId, q.from, q.to);
  }
}
