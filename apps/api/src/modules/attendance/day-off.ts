import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, between, eq } from 'drizzle-orm';
import { DayOffRegistry } from '../leave';
import { hrRosterDay } from './entities/roster';

/** Tells Leave about rostered days off, so leave is counted against the plan the person actually works. */
@Injectable()
export class AttendanceDayOff implements OnModuleInit {
  constructor(private readonly registry: DayOffRegistry) {}

  onModuleInit() {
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
