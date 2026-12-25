import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { APPROVAL_DECIDED_EVENT } from '@boilerplate/contracts';
import { ApprovalsService } from '../../core/approvals';
import { EventRegistry } from '../../core/events/event-registry.service';
import type {
  EventEnvelope,
  EventHandlerContext,
} from '../../core/events/events.types';
import { leaveRequest } from './entities/leave';
import { LEAVE_SUBJECT, postEntry } from './ledger';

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
    if (subject !== LEAVE_SUBJECT || !event.actorId) return;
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
}
