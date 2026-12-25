import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, between, eq } from 'drizzle-orm';
import { DayOffRegistry, PeriodLockRegistry } from '../leave';
import { hrAttendancePeriod } from './entities/period';
import { hrRosterDay } from './entities/roster';

/** What Leave needs to know from Attendance: rostered days off, and which months are frozen. */
@Injectable()
export class AttendanceDayOff implements OnModuleInit {
  constructor(
    private readonly registry: DayOffRegistry,
    private readonly periods: PeriodLockRegistry,
  ) {}

  onModuleInit() {
    this.periods.register('attendance', async (db, from, to) => {
      const rows = await db
        .select({ month: hrAttendancePeriod.month })
        .from(hrAttendancePeriod)
        .where(
          between(hrAttendancePeriod.month, from.slice(0, 7), to.slice(0, 7)),
        );
      return rows.map((r) => r.month);
    });
    this.registry.register('attendance', async (db, employeeId, from, to) => {
      const rows = await db
        .select()
        .from(hrRosterDay)
        .where(
          and(
            eq(hrRosterDay.employeeId, employeeId),
            between(hrRosterDay.workDate, from, to),
          ),
        );
      return new Map(rows.map((r) => [r.workDate, !r.shiftId]));
    });
  }
}
