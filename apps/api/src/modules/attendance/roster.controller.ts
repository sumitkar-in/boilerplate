import { Body, Get, HttpCode, Post, Query } from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { DateRangeDto, RangeListDto } from './dto/attendance.dto';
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
  async plan(@CurrentTenant() t: TenantContext, @Query() q: RangeListDto) {
    const dates = span(q.from, q.to);
    const people = await this.employees.matching(t, {
      ids: q.employeeId ? [q.employeeId] : undefined,
      search: q.search,
      departmentId: q.departmentId,
    });
    // The grid is paged by person: every date of a person arrives together.
    const { limit = 50, offset = 0 } = q;
    const shown = people.slice(offset, offset + limit);
    const plan = await this.roster.plan(
      t,
      shown.map((p) => p.id),
      dates,
    );
    return {
      rows: shown.map((p) => ({
        employeeId: p.id,
        employeeName: p.name,
        days: plan.filter((d) => d.employeeId === p.id),
      })),
      total: people.length,
      limit,
      offset,
    };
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
