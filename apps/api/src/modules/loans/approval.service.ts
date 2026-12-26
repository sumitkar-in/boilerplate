import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { APPROVAL_DECIDED_EVENT } from '@boilerplate/contracts';
import { ApprovalsService } from '../../core/approvals';
import { UserLinksService } from '../people';
import { EventRegistry } from '../../core/events/event-registry.service';
import type {
  EventEnvelope,
  EventHandlerContext,
} from '../../core/events/events.types';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { lnAccount } from './entities/account';

export const LOAN_SUBJECT = 'loans.account';
/** Who may decide a loan when no approval chain names anyone. */
const DECIDE = 'loans:accounts:post';

/** Sends a new loan of a product that asks for it to the approvals inbox, and records the answer. */
@Injectable()
export class LoanApprovalService implements OnModuleInit {
  constructor(
    private readonly approvals: ApprovalsService,
    private readonly events: EventRegistry,
    private readonly links: UserLinksService,
  ) {}

  onModuleInit() {
    this.events.register({
      eventType: APPROVAL_DECIDED_EVENT,
      name: 'loans.apply-approval',
      featureKey: 'loans',
      handle: (event, ctx) => this.apply(event, ctx),
    });
  }

  async submit(
    tx: NodePgDatabase,
    tenant: TenantContext,
    account: typeof lnAccount.$inferSelect,
  ) {
    // The borrower's own login, so that they cannot decide their own loan.
    const borrower = account.employeeId
      ? await this.links.userIdFor(tenant, account.employeeId)
      : null;
    await this.approvals.submit(tx, tenant, {
      subjectUserId: borrower,
      subject: LOAN_SUBJECT,
      subjectId: account.id,
      title: `Loan ${account.accountNo}: ${account.partyRef}`,
      subjectEmployeeId: account.employeeId ?? undefined,
      overridePermission: DECIDE,
    });
  }

  private async apply(event: EventEnvelope, ctx: EventHandlerContext) {
    const { subject, subjectId, outcome } = event.payload as {
      subject: string;
      subjectId: string;
      outcome: 'approved' | 'rejected';
    };
    if (subject !== LOAN_SUBJECT) return;
    await ctx.tx
      .update(lnAccount)
      .set({ approvalStatus: outcome })
      .where(
        and(
          eq(lnAccount.id, subjectId),
          eq(lnAccount.approvalStatus, 'pending'),
        ),
      );
  }
}
