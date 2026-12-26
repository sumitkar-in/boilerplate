import { countedPunches } from './domain/device-log';
import { AttendanceSettingsService } from './settings.service';
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, desc, eq, gte, inArray, lte } from 'drizzle-orm';
import { ApprovalsService } from '../../core/approvals';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { UserLinksService } from '../people';
import { AttendanceDaysService, datesBetween } from './days.service';
import { EmployeesService } from '../employees';
import { TenantsService } from '../../core/tenants/tenants.service';
import { hrPunch } from './entities/attendance';
import { hrShift } from './entities/shift';
import { ShiftRosterService } from './roster.service';
import { AttendanceLocksService } from './locks.service';
import type { AttendanceRequestDto } from './dto/attendance.dto';
import { hrAttendanceRequest } from './entities/request';

export const ATTENDANCE_SUBJECT = 'attendance.request';
export const APPROVE_PERMISSION = 'attendance:requests:approve';
// The longest stretch one request may cover.
const MAX_REQUEST_DAYS = 31;
const DAY_MS = 86_400_000;

@Injectable()
export class AttendanceRequestsService {
  constructor(
    private readonly settings: AttendanceSettingsService,
    private readonly tenantDb: TenantDbService,
    private readonly links: UserLinksService,
    private readonly approvals: ApprovalsService,
    private readonly clock: TenantClock,
    private readonly locks: AttendanceLocksService,
    private readonly plan: ShiftRosterService,
    private readonly days: AttendanceDaysService,
    private readonly tenants: TenantsService,
    private readonly employees: EmployeesService,
  ) {}

  async mine(tenant: TenantContext) {
    const me = await this.links.self(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrAttendanceRequest)
        .where(eq(hrAttendanceRequest.employeeId, me.id))
        .orderBy(desc(hrAttendanceRequest.fromDate))
        .limit(MAX_REQUEST_DAYS * 2),
    );
  }

  async apply(tenant: TenantContext, dto: AttendanceRequestDto) {
    const me = await this.links.self(tenant);
    const values = {
      ...(await this.checked(tenant, dto)),
      ...(await this.shiftDetails(tenant, me.id, dto)),
    };
    await this.locks.assertOpen(
      tenant,
      [me.id],
      values.fromDate,
      values.toDate,
    );
    if (dto.kind === 'regularisation')
      await this.assertFitsDay(tenant, me.id, values);
    const detail = await this.detail(tenant, values);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [clash] = await tx
          .select({ id: hrAttendanceRequest.id })
          .from(hrAttendanceRequest)
          .where(
            and(
              eq(hrAttendanceRequest.employeeId, me.id),
              eq(hrAttendanceRequest.kind, dto.kind),
              inArray(hrAttendanceRequest.status, ['pending', 'approved']),
              lte(hrAttendanceRequest.fromDate, values.toDate),
              gte(hrAttendanceRequest.toDate, values.fromDate),
            ),
          )
          .limit(1);
        if (clash)
          throw new ConflictException('A request already covers those dates');
        const [row] = await tx
          .insert(hrAttendanceRequest)
          .values({ ...values, employeeId: me.id })
          .returning();
        const [subjectUserId] = await this.links.userIdsFor(tx, [me.id]);
        await this.approvals.submit(tx, tenant, {
          subject: ATTENDANCE_SUBJECT,
          subjectId: row.id,
          title: `${me.name}: ${row.kind.replace(/_/g, ' ')}, ${row.fromDate}${detail}`,
          subjectEmployeeId: me.id,
          subjectUserId,
          context: { departmentId: me.departmentId },
          overridePermission: APPROVE_PERMISSION,
        });
        return row;
      }),
    );
  }

  private async assertFitsDay(
    tenant: TenantContext,
    employeeId: string,
    values: { fromDate: string; inAt?: Date | null; outAt?: Date | null },
  ) {
    const given = [values.inAt, values.outAt].filter((at): at is Date => !!at);
    const onDay = async (at: Date) =>
      (await this.days.workDateFor(tenant, employeeId, at)) === values.fromDate;
    for (const at of given)
      if (!(await onDay(at)))
        throw new BadRequestException('That time does not belong to the day');
    const day = Date.parse(values.fromDate);
    const near = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ punchedAt: hrPunch.punchedAt, source: hrPunch.source })
        .from(hrPunch)
        .where(
          and(
            eq(hrPunch.employeeId, employeeId),
            gte(hrPunch.punchedAt, new Date(day - DAY_MS)),
            lte(hrPunch.punchedAt, new Date(day + 2 * DAY_MS)),
          ),
        ),
    );
    let existing = 0;
    const { duplicatePunchSeconds } = await this.settings.get(tenant);
    for (const at of countedPunches(near, duplicatePunchSeconds))
      if (await onDay(new Date(at))) existing += 1;
    if (existing && (existing + given.length) % 2)
      throw new ConflictException(
        'That day already has a punch: give only the time that is missing',
      );
  }

  /** What the approver is being asked to accept, in the company's own clock. */
  private async detail(
    tenant: TenantContext,
    values: {
      minutes?: number;
      inAt?: Date | null;
      outAt?: Date | null;
      shiftId?: string | null;
      withEmployeeId?: string;
      withShiftId?: string | null;
    },
  ) {
    const zone = (await this.tenants.getSettings(tenant.tenantId))?.settings
      .general.timezone;
    const clock = new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: zone || 'UTC',
    });
    const parts: string[] = [];
    if (values.minutes) parts.push(`${values.minutes} minutes`);
    if (values.inAt) parts.push(`in ${clock.format(values.inAt)}`);
    if (values.outAt) parts.push(`out ${clock.format(values.outAt)}`);
    const shift = async (id?: string | null) => {
      if (!id) return 'no shift';
      const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
        db
          .select({ name: hrShift.name })
          .from(hrShift)
          .where(eq(hrShift.id, id)),
      );
      return row?.name ?? 'no shift';
    };
    if (values.shiftId) parts.push(`to ${await shift(values.shiftId)}`);
    if (values.withEmployeeId) {
      const names = await this.employees.namesOf(tenant, [
        values.withEmployeeId,
      ]);
      parts.push(
        `swapping with ${names.get(values.withEmployeeId) ?? 'a colleague'} (who takes ${await shift(values.withShiftId)})`,
      );
    }
    return parts.length ? `, ${parts.join(', ')}` : '';
  }

  /** The shifts a change or swap is about, fixed when it is asked so approval applies what was seen. */
  private async shiftDetails(
    tenant: TenantContext,
    employeeId: string,
    dto: AttendanceRequestDto,
  ) {
    if (dto.kind === 'shift_change') {
      if (!dto.shiftId) throw new BadRequestException('Choose the shift');
      return { shiftId: dto.shiftId };
    }
    if (dto.kind !== 'shift_swap') return {};
    if (!dto.withEmployeeId || dto.withEmployeeId === employeeId)
      throw new BadRequestException('Choose a colleague to swap with');
    const [mine, theirs] = await this.plan.resolve(
      tenant,
      [employeeId, dto.withEmployeeId],
      [dto.fromDate],
    );
    if (mine.shiftId === theirs.shiftId)
      throw new BadRequestException('You already have the same shift that day');
    return {
      shiftId: theirs.shiftId,
      withEmployeeId: dto.withEmployeeId,
      withShiftId: mine.shiftId,
    };
  }

  private async checked(tenant: TenantContext, dto: AttendanceRequestDto) {
    const toDate = dto.toDate ?? dto.fromDate;
    const length = datesBetween(dto.fromDate, toDate).length;
    if (!length || length > MAX_REQUEST_DAYS)
      throw new BadRequestException('Ask for at most a month at a time');
    const base = {
      kind: dto.kind,
      fromDate: dto.fromDate,
      toDate,
      reason: dto.reason,
    };
    if (dto.kind.startsWith('shift_') && toDate !== dto.fromDate)
      throw new BadRequestException('A shift change is for one date');
    if (dto.kind === 'overtime') {
      if (toDate !== dto.fromDate || !dto.minutes)
        throw new BadRequestException(
          'Overtime is for one date and needs the minutes',
        );
      if (dto.fromDate > (await this.clock.today(tenant)))
        throw new BadRequestException('That day has not happened yet');
      return { ...base, minutes: dto.minutes };
    }
    if (dto.kind !== 'regularisation') return base;
    const inAt = dto.inAt ? new Date(dto.inAt) : null;
    const outAt = dto.outAt ? new Date(dto.outAt) : null;
    if (toDate !== dto.fromDate || (!inAt && !outAt))
      throw new BadRequestException(
        'A correction is for one date and needs a time',
      );
    if (dto.fromDate > (await this.clock.today(tenant)))
      throw new BadRequestException('That day has not happened yet');
    for (const at of [inAt, outAt])
      if (at && at > new Date())
        throw new BadRequestException('That time has not happened yet');
    if (inAt && outAt && outAt <= inAt)
      throw new BadRequestException('Out must be after in');
    return { ...base, inAt, outAt };
  }
}
