import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { APPROVAL_DECIDED_EVENT } from '@boilerplate/contracts';
import { ApprovalsService } from '../../core/approvals';
import { EventRegistry } from '../../core/events/event-registry.service';
import type {
  EventEnvelope,
  EventHandlerContext,
} from '../../core/events/events.types';
import { leaveYearOf } from './domain/leave-days';
import { hrCompOff } from './entities/comp-off';
import { leaveEntry, leaveRequest } from './entities/leave';
import { LeaveSetupService } from './setup.service';
import { hrHolidayClaim } from './entities/holiday-claim';
import {
  COMP_OFF_SUBJECT,
  HOLIDAY_SUBJECT,
  LEAVE_SUBJECT,
  postEntry,
} from './ledger';

type Outcome = {
  requestId: string;
  subject: string;
  subjectId: string;
  outcome: 'approved' | 'rejected';
};

/** Applies an approval decision to the leave request, once. */
@Injectable()
export class LeaveApprovalOutcome implements OnModuleInit {
  constructor(
    private readonly events: EventRegistry,
    private readonly approvals: ApprovalsService,
    private readonly setup: LeaveSetupService,
  ) {}

  onModuleInit() {
    this.events.register({
      eventType: APPROVAL_DECIDED_EVENT,
      name: 'leave.apply-approval',
      featureKey: 'leave',
      handle: (event, ctx) => this.apply(event, ctx),
    });
  }

  private async apply(event: EventEnvelope, { tx }: EventHandlerContext) {
    const { subject, subjectId, outcome } = event.payload as Outcome;
    if (!event.actorId) return;
    if (subject === COMP_OFF_SUBJECT)
      return this.applyCompOff(tx, subjectId, outcome, event.actorId);
    if (subject === HOLIDAY_SUBJECT) {
      await tx
        .update(hrHolidayClaim)
        .set({ status: outcome })
        .where(
          and(
            eq(hrHolidayClaim.id, subjectId),
            eq(hrHolidayClaim.status, 'pending'),
          ),
        );
      return;
    }
    if (subject !== LEAVE_SUBJECT) return;
    const { requestId } = event.payload as Outcome;
    const { note } = await this.approvals.summary(tx, requestId);
    // A request withdrawn in the meantime is no longer pending and is left alone.
    const [row] = await tx
      .update(leaveRequest)
      .set({
        status: outcome,
        decidedBy: event.actorId,
        decidedAt: event.createdAt,
        decisionNote: note,
      })
      .where(
        and(eq(leaveRequest.id, subjectId), eq(leaveRequest.status, 'pending')),
      )
      .returning();
    if (row && outcome === 'approved')
      await postEntry(tx, row, 'taken', -row.units, event.actorId);
  }

  private async applyCompOff(
    tx: EventHandlerContext['tx'],
    id: string,
    outcome: Outcome['outcome'],
    decider: string,
  ) {
    const [claim] = await tx
      .update(hrCompOff)
      .set({ status: outcome })
      .where(and(eq(hrCompOff.id, id), eq(hrCompOff.status, 'pending')))
      .returning();
    if (!claim || outcome !== 'approved') return;
    const { yearStartMonth } = await this.setup.readSettings(tx);
    await tx.insert(leaveEntry).values({
      employeeId: claim.employeeId,
      leaveTypeId: claim.leaveTypeId,
      leaveYear: leaveYearOf(claim.workedOn, yearStartMonth),
      units: claim.units,
      kind: 'accrual',
      periodKey: `co:${claim.workedOn}`,
      createdBy: decider,
    });
  }
}
