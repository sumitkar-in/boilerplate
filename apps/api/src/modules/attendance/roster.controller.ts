import { Body, Get, HttpCode, Post, Query } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { DateRangeDto } from './dto/attendance.dto';
import { GenerateRosterDto, RotationDto, SetRosterDto } from './dto/roster.dto';
import { ShiftRosterService, span } from './roster.service';

@TenantModuleController('attendance')
export class RosterController {
  constructor(
    private readonly roster: ShiftRosterService,
    private readonly employees: EmployeesService,
  ) {}

  @Get('rotations')
  @Permissions('attendance:assignments:read')
  rotations(@CurrentTenant() t: TenantContext) {
    return this.roster.rotations(t);
  }

  @Post('rotations')
  @Permissions('attendance:assignments:create')
  addRotation(@CurrentTenant() t: TenantContext, @Body() dto: RotationDto) {
    return this.roster.addRotation(t, dto);
  }

  @Get('roster')
  @Permissions('attendance:assignments:read')
  async plan(@CurrentTenant() t: TenantContext, @Query() q: DateRangeDto) {
    const ids = q.employeeId ? [q.employeeId] : await this.employees.allIds(t);
    const rows = await this.roster.resolve(t, ids, span(q.from, q.to));
    const names = await this.employees.namesOf(t, ids);
    return rows.map((r) => ({ ...r, employeeName: names.get(r.employeeId) }));
  }

  @Post('roster')
  @HttpCode(200)
  @Permissions('attendance:assignments:create')
  set(@CurrentTenant() t: TenantContext, @Body() dto: SetRosterDto) {
    return this.roster.set(t, dto);
  }

  @Post('roster/generate')
  @HttpCode(200)
  @Permissions('attendance:assignments:create')
  generate(@CurrentTenant() t: TenantContext, @Body() dto: GenerateRosterDto) {
    return this.roster.generate(t, dto);
  }

  @Get('roster/shortages')
  @Permissions('attendance:assignments:read')
  shortages(@CurrentTenant() t: TenantContext, @Query() q: DateRangeDto) {
    return this.roster.shortages(t, q.from, q.to);
  }
}
