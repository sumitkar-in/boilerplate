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
import { datesBetween } from './days.service';
import { ShiftRosterService } from './roster.service';
import { AttendanceLocksService } from './locks.service';
import type { AttendanceRequestDto } from './dto/attendance.dto';
import { hrAttendanceRequest } from './entities/request';

export const ATTENDANCE_SUBJECT = 'attendance.request';
export const APPROVE_PERMISSION = 'attendance:requests:approve';
// The longest stretch one request may cover.
const MAX_REQUEST_DAYS = 31;

@Injectable()
export class AttendanceRequestsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly links: UserLinksService,
    private readonly approvals: ApprovalsService,
    private readonly clock: TenantClock,
    private readonly locks: AttendanceLocksService,
    private readonly plan: ShiftRosterService,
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
    await this.locks.assertOpen(tenant, values.fromDate, values.toDate);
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
          title: `${me.name}: ${row.kind.replace(/_/g, ' ')}, ${row.fromDate}`,
          subjectEmployeeId: me.id,
          subjectUserId,
          context: { departmentId: me.departmentId },
          overridePermission: APPROVE_PERMISSION,
        });
        return row;
      }),
    );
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
    if (dto.kind !== 'regularisation') return base;
    const inAt = dto.inAt ? new Date(dto.inAt) : null;
    const outAt = dto.outAt ? new Date(dto.outAt) : null;
    if (toDate !== dto.fromDate || (!inAt && !outAt))
      throw new BadRequestException(
        'A correction is for one date and needs a time',
      );
    if (dto.fromDate > (await this.clock.today(tenant)))
      throw new BadRequestException('That day has not happened yet');
    // The times belong to the day being corrected: its date, or the morning after for a night shift.
    const day = Date.parse(dto.fromDate);
    for (const at of [inAt, outAt])
      if (
        at &&
        (at > new Date() || Math.abs(at.getTime() - day) > 2 * 86_400_000)
      )
        throw new BadRequestException('That time does not belong to the day');
    if (inAt && outAt && outAt <= inAt)
      throw new BadRequestException('Out must be after in');
    return { ...base, inAt, outAt };
  }
}
