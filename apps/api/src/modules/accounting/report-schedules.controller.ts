import { Body, Delete, Get, Param, ParseUUIDPipe, Put } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { ReportScheduleDto } from './dto/report-schedule.dto';
import { ReportSchedulesService } from './report-schedules.service';

@TenantModuleController('accounting', 'accounting/report-schedules')
export class ReportSchedulesController {
  constructor(private readonly schedules: ReportSchedulesService) {}

  @Get()
  @Permissions('accounting:reports:read')
  list(@CurrentTenant() tenant: TenantContext) {
    return this.schedules.list(tenant);
  }

  @Put()
  @Permissions('accounting:reports:read')
  save(@CurrentTenant() tenant: TenantContext, @Body() dto: ReportScheduleDto) {
    return this.schedules.save(tenant, dto);
  }

  @Delete(':id')
  @Permissions('accounting:reports:read')
  remove(
    @CurrentTenant() tenant: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.schedules.remove(tenant, id);
  }
}
