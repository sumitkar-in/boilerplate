import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import {
  APPROVAL_DECIDED_EVENT,
  PERFORMANCE_REVIEW_SUBJECT,
} from '@boilerplate/contracts';
import { EventRegistry } from '../../core/events/event-registry.service';
import type {
  EventEnvelope,
  EventHandlerContext,
} from '../../core/events/events.types';
import { pfReview } from './entities/review';

/** Records the answer from the approvals inbox. A rejected review opens again. */
@Injectable()
export class ReviewApprovalService implements OnModuleInit {
  constructor(private readonly events: EventRegistry) {}

  onModuleInit() {
    this.events.register({
      eventType: APPROVAL_DECIDED_EVENT,
      name: 'performance.apply-approval',
      featureKey: 'performance',
      handle: (event, ctx) => this.apply(event, ctx),
    });
  }

  private async apply(event: EventEnvelope, ctx: EventHandlerContext) {
    const { subject, subjectId, outcome } = event.payload as {
      subject: string;
      subjectId: string;
      outcome: 'approved' | 'rejected';
    };
    if (subject !== PERFORMANCE_REVIEW_SUBJECT) return;
    await ctx.tx
      .update(pfReview)
      .set({ status: outcome === 'approved' ? 'approved' : 'open' })
      .where(and(eq(pfReview.id, subjectId), eq(pfReview.status, 'pending')));
  }
}
