import {
  BadRequestException,
  Body,
  Get,
  HttpCode,
  Ip,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentTenant } from '../../core/common/decorators/current-tenant.decorator';
import { Permissions } from '../../core/common/decorators/permissions.decorator';
import { SharedAccess } from '../../core/common/decorators/shared-access.decorator';
import { TenantModuleController } from '../../core/common/decorators/tenant-module-controller.decorator';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { UserLinksService } from '../people';
import { CaptureService } from './capture.service';
import { AttendanceDaysService, datesBetween } from './days.service';
import {
  AttendanceSettingsDto,
  DateRangeDto,
  RangeListDto,
  ManualPunchDto,
  PunchRangeDto,
  SelfPunchDto,
} from './dto/attendance.dto';
import { PunchesService } from './punches.service';
import { ShiftRosterService } from './roster.service';
import { ShiftsService } from './shifts.service';
import { AttendanceSettingsService } from './settings.service';

const OWN = "Acts only on the employee linked to the caller's login";
// Two months: the longest range one request may read or rebuild.
const MAX_DAYS = 62;
const RECENT_PUNCHES = 20;

function withoutSecret<T extends { codeSecret: string | null }>(row: T) {
  const { codeSecret: _secret, ...rest } = row;
  return rest;
}

function checked({ from, to }: DateRangeDto) {
  const length = datesBetween(from, to).length;
  if (!length || length > MAX_DAYS)
    throw new BadRequestException('Ask for at most two months at a time');
  return { from, to };
}

@TenantModuleController('attendance')
export class DaysController {
  constructor(
    private readonly days: AttendanceDaysService,
    private readonly punches: PunchesService,
    private readonly settings: AttendanceSettingsService,
    private readonly employees: EmployeesService,
    private readonly links: UserLinksService,
    private readonly capture: CaptureService,
    private readonly roster: ShiftRosterService,
    private readonly shifts: ShiftsService,
  ) {}

  @Get('settings')
  @Permissions('attendance:settings:read')
  async getSettings(@CurrentTenant() t: TenantContext) {
    return withoutSecret(await this.settings.get(t));
  }

  @Patch('settings')
  @Permissions('attendance:settings:update')
  async updateSettings(
    @CurrentTenant() t: TenantContext,
    @Body() dto: AttendanceSettingsDto,
  ) {
    return withoutSecret(await this.settings.update(t, dto));
  }

  /** The time is the server's: a person cannot choose when they punched. */
  @Post('me/punches')
  @SharedAccess(OWN)
  async punch(
    @CurrentTenant() t: TenantContext,
    @Body() dto: SelfPunchDto,
    @Ip() address: string,
  ) {
    const me = await this.links.self(t);
    const place = await this.capture.check(t, me.id, dto, address);
    return this.punches.record(
      t,
      {
        employeeId: me.id,
        punchedAt: new Date(),
        source: dto.source ?? 'web',
        note: dto.note,
      },
      place,
    );
  }

  @Get('me/punches')
  @SharedAccess(OWN)
  async myPunches(
    @CurrentTenant() t: TenantContext,
    @Query() q: PunchRangeDto,
  ) {
    const me = await this.links.self(t);
    if (!q.from && !q.to) return this.punches.recent(t, me.id, RECENT_PUNCHES);
    const { from, to } = checked({ from: q.from ?? '', to: q.to ?? '' });
    return this.punches.between(t, me.id, from, to);
  }

  /** What you are due to work, rostered days and days off included. */
  @Get('me/roster')
  @SharedAccess(OWN)
  async myRoster(@CurrentTenant() t: TenantContext, @Query() q: DateRangeDto) {
    const { from, to } = checked(q);
    const me = await this.links.self(t);
    const [plan, shifts] = await Promise.all([
      this.roster.plan(t, [me.id], datesBetween(from, to)),
      this.shifts.list(t),
    ]);
    const byId = new Map(shifts.map((s) => [s.id, s]));
    return plan.map((day) => {
      const shift = day.shiftId ? byId.get(day.shiftId) : undefined;
      return {
        date: day.workDate,
        off: day.off || (day.rostered && !day.shiftId),
        shiftName: day.off ? null : (shift?.name ?? null),
        segments: day.off ? [] : (shift?.segments ?? []),
      };
    });
  }

  @Get('me/days')
  @SharedAccess(OWN)
  async myDays(@CurrentTenant() t: TenantContext, @Query() q: DateRangeDto) {
    const { from, to } = checked(q);
    const me = await this.links.self(t);
    return this.days.list(t, [me.id], from, to);
  }

  @Get('team/days')
  @SharedAccess("Lists only the caller's reporting line")
  async teamDays(@CurrentTenant() t: TenantContext, @Query() q: RangeListDto) {
    const me = await this.links.self(t);
    return this.dayPage(t, q, await this.employees.reportIds(t, me.id));
  }

  @Post('punches')
  @Permissions('attendance:punches:create')
  async manual(@CurrentTenant() t: TenantContext, @Body() dto: ManualPunchDto) {
    await this.employees.findOne(t, dto.employeeId);
    const punchedAt = new Date(dto.punchedAt);
    if (punchedAt > new Date())
      throw new BadRequestException('A punch cannot be in the future');
    return this.punches.record(t, {
      employeeId: dto.employeeId,
      punchedAt,
      source: 'manual',
      note: dto.note,
    });
  }

  @Get('days')
  @Permissions('attendance:days:read')
  all(@CurrentTenant() t: TenantContext, @Query() q: RangeListDto) {
    return this.dayPage(t, q);
  }

  private async dayPage(t: TenantContext, q: RangeListDto, within?: string[]) {
    const { from, to } = checked(q);
    const one = q.employeeId ? [q.employeeId] : undefined;
    const people = await this.employees.matching(t, {
      ids: within ?? one,
      search: q.search,
      departmentId: q.departmentId,
    });
    const { limit = 50, offset = 0 } = q;
    const page = await this.days.page(
      t,
      people.map((p) => p.id),
      from,
      to,
      limit,
      offset,
    );
    const names = new Map(people.map((p) => [p.id, p.name]));
    return {
      rows: page.rows.map((r) => ({
        ...r,
        employeeName: names.get(r.employeeId) ?? '',
      })),
      total: page.total,
      limit,
      offset,
    };
  }

  @Post('days/recalculate')
  @HttpCode(200)
  @Permissions('attendance:days:update')
  async recalculate(
    @CurrentTenant() t: TenantContext,
    @Body() dto: DateRangeDto,
  ) {
    const { from, to } = checked(dto);
    const ids = dto.employeeId ? [dto.employeeId] : await this.everyone(t);
    return this.days.recalculate(t, ids, from, to);
  }

  private everyone(t: TenantContext) {
    return this.employees.allIds(t);
  }
}
