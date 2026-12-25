import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { Queue } from 'bullmq';
import { and, eq, sql } from 'drizzle-orm';
import { APPROVAL_DECIDED_EVENT } from '@boilerplate/contracts';
import { EventRegistry } from '../../core/events/event-registry.service';
import type {
  EventEnvelope,
  EventHandlerContext,
} from '../../core/events/events.types';
import { LeaveCalendarService } from '../leave';
import {
  ATTENDANCE_DAYS_QUEUE,
  RECALCULATE_JOB,
} from './cron/attendance-days.cron';
import { hrPunch } from './entities/attendance';
import { hrRosterDay } from './entities/roster';
import { hrAttendanceRequest } from './entities/request';
import { ATTENDANCE_SUBJECT } from './requests.service';

type Outcome = {
  subject: string;
  subjectId: string;
  outcome: 'approved' | 'rejected';
};

/**
 * Applies approved attendance requests, then has the affected days rebuilt. Two handlers on purpose: the first
 * commits its records, the second only queues work, so nothing opens a connection inside another's transaction.
 */
@Injectable()
export class AttendanceApprovalOutcome implements OnModuleInit {
  constructor(
    private readonly events: EventRegistry,
    private readonly leave: LeaveCalendarService,
    @InjectQueue(ATTENDANCE_DAYS_QUEUE) private readonly queue: Queue,
  ) {}

  onModuleInit() {
    const register = (
      name: string,
      handle: (e: EventEnvelope, c: EventHandlerContext) => Promise<void>,
    ) =>
      this.events.register({
        eventType: APPROVAL_DECIDED_EVENT,
        name,
        featureKey: 'attendance',
        handle,
      });
    register('attendance.apply-approval', (e, c) => this.apply(e, c));
    register('attendance.rebuild-days', (e, c) => this.rebuild(e, c));
  }

  private async apply(event: EventEnvelope, { tx }: EventHandlerContext) {
    const { subject, subjectId, outcome } = event.payload as Outcome;
    if (subject !== ATTENDANCE_SUBJECT) return;
    const [row] = await tx
      .update(hrAttendanceRequest)
      .set({ status: outcome })
      .where(
        and(
          eq(hrAttendanceRequest.id, subjectId),
          eq(hrAttendanceRequest.status, 'pending'),
        ),
      )
      .returning();
    if (!row || outcome !== 'approved') return;
    if (row.kind === 'shift_change' || row.kind === 'shift_swap')
      return this.applyShift(tx, row);
    if (row.kind !== 'regularisation') return;
    const punches = [row.inAt, row.outAt]
      .filter((at): at is Date => !!at)
      .map((punchedAt, i) => ({
        employeeId: row.employeeId,
        punchedAt,
        source: 'correction' as const,
        externalId: `${row.id}:${i}`,
        note: row.reason,
        createdBy: event.actorId,
      }));
    await tx.insert(hrPunch).values(punches).onConflictDoNothing();
  }

  private async applyShift(
    tx: EventHandlerContext['tx'],
    row: typeof hrAttendanceRequest.$inferSelect,
  ) {
    const rows = [{ employeeId: row.employeeId, shiftId: row.shiftId }];
    if (row.withEmployeeId)
      rows.push({ employeeId: row.withEmployeeId, shiftId: row.withShiftId });
    await tx
      .insert(hrRosterDay)
      .values(rows.map((r) => ({ ...r, workDate: row.fromDate })))
      .onConflictDoUpdate({
        target: [hrRosterDay.employeeId, hrRosterDay.workDate],
        set: { shiftId: sql`excluded.shift_id` },
      });
  }

  private async rebuild(
    event: EventEnvelope,
    { tx, tenant }: EventHandlerContext,
  ) {
    const { subject, subjectId, outcome } = event.payload as Outcome;
    if (outcome !== 'approved') return;
    let range: { employeeId: string; from: string; to: string } | null = null;
    if (subject === ATTENDANCE_SUBJECT) {
      const [row] = await tx
        .select()
        .from(hrAttendanceRequest)
        .where(eq(hrAttendanceRequest.id, subjectId));
      if (row)
        range = {
          employeeId: row.employeeId,
          from: row.fromDate,
          to: row.toDate,
        };
    } else if (subject === 'leave.request') {
      range = await this.leave.rangeOf(tx, subjectId);
    }
    if (!range) return;
    await this.queue.add(
      RECALCULATE_JOB,
      { tenantId: tenant.id, schemaName: tenant.schemaName, ...range },
      // Leave applies its own handler to the same event; give it time to commit.
      { delay: 5_000, removeOnComplete: true },
    );
  }
}
