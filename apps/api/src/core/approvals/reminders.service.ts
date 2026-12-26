import { Injectable } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { APPROVAL_REMINDER_EVENT } from '@boilerplate/contracts';
import { TenantDbService } from '../database/tenant-db.service';
import { EventsService } from '../events/events.service';
import {
  approvalAction,
  approvalAssignee,
  approvalRequest,
} from './approvals.schema';
import { ApprovalsService } from './approvals.service';
import type { ApprovalTenant } from './approvers.service';
import { delegatesOf } from './delegators';
import { dueAction } from './domain/due';

/** Reminds approvers who sit on a request and brings in more when a step's time is up. */
@Injectable()
export class ApprovalRemindersService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly approvals: ApprovalsService,
    private readonly events: EventsService,
  ) {}

  /** Returns how many requests were acted on. Safe to run again: actions already taken are on record. */
  async sweep(tenant: ApprovalTenant, now = new Date()) {
    const open = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: approvalRequest.id })
        .from(approvalRequest)
        .where(eq(approvalRequest.status, 'pending')),
    );
    let acted = 0;
    for (const { id } of open)
      if (await this.handle(tenant, id, now)) acted += 1;
    return acted;
  }

  private handle(tenant: ApprovalTenant, id: string, now: Date) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [request] = await tx
          .select()
          .from(approvalRequest)
          .where(eq(approvalRequest.id, id))
          .for('update');
        if (request?.status !== 'pending') return false;
        // Also catches changes nothing reported, such as a role given to somebody else.
        await this.approvals.refresh(tx, tenant, request);
        const done = await tx
          .select({ action: approvalAction.action })
          .from(approvalAction)
          .where(
            and(
              eq(approvalAction.requestId, id),
              eq(approvalAction.step, request.currentStep),
            ),
          );
        const step = request.steps[request.currentStep];
        const due = dueAction(
          step,
          request.stepStartedAt,
          now,
          new Set(done.map((d) => d.action)),
        );
        if (!due) return false;
        const users =
          due === 'escalate'
            ? await this.approvals.assign(tx, tenant, request, step.escalateTo)
            : (
                await tx
                  .select({ userId: approvalAssignee.userId })
                  .from(approvalAssignee)
                  .where(
                    and(
                      eq(approvalAssignee.requestId, id),
                      eq(approvalAssignee.step, request.currentStep),
                    ),
                  )
              ).map((r) => r.userId);
        await tx.insert(approvalAction).values({
          requestId: id,
          step: request.currentStep,
          action: due,
        });
        await this.events.publish(tx, {
          type: APPROVAL_REMINDER_EVENT,
          payload: {
            requestId: id,
            userIds: [
              ...new Set([...users, ...(await delegatesOf(tx, users))]),
            ].filter(
              (u) => u !== request.requestedBy && u !== request.subjectUserId,
            ),
          },
        });
        return true;
      }),
    );
  }
}
