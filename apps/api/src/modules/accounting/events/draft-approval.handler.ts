import { HttpException, Injectable, OnModuleInit } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import {
  ACCOUNTING_FEATURE_KEY,
  APPROVAL_DECIDED_EVENT,
  DRAFT_APPROVAL_SUBJECT,
  VOUCHER_DRAFT_SUBJECT,
} from '@boilerplate/contracts';
import { ApprovalsService } from '../../../core/approvals';
import { EventRegistry } from '../../../core/events/event-registry.service';
import type {
  EventEnvelope,
  EventHandlerContext,
} from '../../../core/events/events.types';
import { DraftApprovalService } from '../draft-approval.service';
import { acVoucherDraft } from '../entities/voucher-draft';
import { VoucherDraftsService } from '../voucher-drafts.service';

type Outcome = {
  requestId: string;
  subject: string;
  subjectId: string;
  outcome: 'approved' | 'rejected';
};

/** Posts an approved voucher draft, exactly once, and applies approved settings changes (ADR 0128). */
@Injectable()
export class DraftApprovalHandler implements OnModuleInit {
  constructor(
    private readonly events: EventRegistry,
    private readonly approvals: ApprovalsService,
    private readonly settings: DraftApprovalService,
    private readonly drafts: VoucherDraftsService,
  ) {}

  onModuleInit() {
    this.events.register({
      eventType: APPROVAL_DECIDED_EVENT,
      name: 'accounting.apply-draft-approval',
      featureKey: ACCOUNTING_FEATURE_KEY,
      handle: (event, ctx) => this.apply(event, ctx),
    });
  }

  private async apply(
    event: EventEnvelope,
    { tx, tenant }: EventHandlerContext,
  ) {
    const { requestId, subject, subjectId, outcome } = event.payload as Outcome;
    const approved = outcome === 'approved';
    if (subject === DRAFT_APPROVAL_SUBJECT)
      return this.settings.decided(tx, requestId, approved);
    if (subject !== VOUCHER_DRAFT_SUBJECT) return;

    const [draft] = await tx
      .select()
      .from(acVoucherDraft)
      .where(eq(acVoucherDraft.id, subjectId))
      .for('update');
    // A decision on an earlier submission of an edited or withdrawn draft must not post it.
    if (draft?.status !== 'submitted' || draft.approvalRequestId !== requestId)
      return;

    if (!approved) {
      const { note } = await this.approvals.summary(tx, requestId);
      return this.close(tx, draft.id, 'rejected', note);
    }
    try {
      // A savepoint: a refusal by the books leaves no voucher and no number behind.
      await tx.transaction(async (sp) => {
        const { voucher } = await this.drafts.postDraft(
          {
            tenantId: tenant.id,
            schemaName: tenant.schemaName,
            userId: draft.createdBy,
          },
          sp,
          draft,
        );
        await this.drafts.markPosted(sp, draft.id, voucher.id);
      });
    } catch (e) {
      // Only a business refusal ends here; anything else is retried by the relay.
      if (!(e instanceof HttpException) || e.getStatus() >= 500) throw e;
      await this.close(tx, draft.id, 'failed', e.message);
    }
  }

  private async close(
    tx: EventHandlerContext['tx'],
    id: string,
    status: 'rejected' | 'failed',
    reason: string | null,
  ) {
    await tx
      .update(acVoucherDraft)
      .set({ status, failureReason: reason })
      .where(eq(acVoucherDraft.id, id));
  }
}
