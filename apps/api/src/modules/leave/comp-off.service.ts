import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, desc, eq } from 'drizzle-orm';
import { LEAVE_UNITS_PER_DAY } from '@boilerplate/contracts';
import { ApprovalsService } from '../../core/approvals';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { UserLinksService } from '../people';
import { DayOffRegistry } from './day-off.registry';
import { isWorkingDay } from './domain/leave-days';
import type { CompOffDto } from './dto/leave.dto';
import { hrCompOff } from './entities/comp-off';
import { leaveHoliday, leaveType } from './entities/leave';
import { COMP_OFF_SUBJECT } from './ledger';
import { LeaveSetupService } from './setup.service';

@Injectable()
export class CompOffService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly links: UserLinksService,
    private readonly setup: LeaveSetupService,
    private readonly approvals: ApprovalsService,
    private readonly clock: TenantClock,
    private readonly daysOff: DayOffRegistry,
  ) {}

  async mine(tenant: TenantContext) {
    const me = await this.links.self(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrCompOff)
        .where(eq(hrCompOff.employeeId, me.id))
        .orderBy(desc(hrCompOff.workedOn)),
    );
  }

  /** Claims time off for a weekly off or holiday that was worked; it is credited once approved. */
  async claim(tenant: TenantContext, dto: CompOffDto) {
    const me = await this.links.self(tenant);
    if (dto.workedOn > (await this.clock.today(tenant)))
      throw new BadRequestException('Claim it after the day has been worked');
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [type] = await tx
          .select()
          .from(leaveType)
          .where(
            and(eq(leaveType.isCompOff, true), eq(leaveType.isActive, true)),
          )
          .limit(1);
        if (!type)
          throw new ConflictException(
            'No compensatory off leave type is set up',
          );
        const { weeklyOff } = await this.setup.readSettings(tx);
        const holidays = await tx
          .select()
          .from(leaveHoliday)
          .where(
            and(
              eq(leaveHoliday.holidayDate, dto.workedOn),
              eq(leaveHoliday.isOptional, false),
            ),
          );
        const calendar = await this.daysOff.calendarFor(
          tx,
          tenant,
          {
            weeklyOff,
            holidays: new Set(holidays.map((h) => h.holidayDate)),
          },
          me.id,
          dto.workedOn,
          dto.workedOn,
        );
        if (isWorkingDay(dto.workedOn, calendar))
          throw new BadRequestException('That was an ordinary working day');
        const [row] = await tx
          .insert(hrCompOff)
          .values({
            employeeId: me.id,
            leaveTypeId: type.id,
            workedOn: dto.workedOn,
            units: dto.halfDay ? LEAVE_UNITS_PER_DAY / 2 : LEAVE_UNITS_PER_DAY,
            reason: dto.reason,
          })
          .returning();
        const [subjectUserId] = await this.links.userIdsFor(tx, [me.id]);
        await this.approvals.submit(tx, tenant, {
          subject: COMP_OFF_SUBJECT,
          subjectId: row.id,
          title: `${me.name}: comp-off for ${row.workedOn}`,
          subjectEmployeeId: me.id,
          subjectUserId,
          context: { departmentId: me.departmentId },
          overridePermission: 'leave:requests:approve',
        });
        return row;
      }),
    );
  }
}
