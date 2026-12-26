import {
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { and, asc, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { APPROVAL_DECIDED_EVENT } from '@boilerplate/contracts';
import { assertFound, listAndCount } from '../common/crud/crud.helpers';
import type { ListQueryConfig } from '../common/query/list-query.builder';
import { TenantDbService } from '../database/tenant-db.service';
import { EventsService } from '../events/events.service';
import type { TenantContext } from '../tenants/tenant-context';
import {
  approvalAction,
  approvalAssignee,
  approvalChain,
  approvalRequest,
} from './approvals.schema';
import { ApproversService, type ApprovalTenant } from './approvers.service';
import type { InboxQueryDto } from './dto/approval.dto';
import { assigneeIsMe, delegatorsOf } from './delegators';
import { pickChain, stepsFor, type Context, type Step } from './domain/chain';
import { permits } from './permits';

export type Submission = {
  /** `<module>.<entity>`, matching the chain it follows. */
  subject: string;
  subjectId: string;
  title: string;
  subjectEmployeeId?: string | null;
  /** The person the request is about; they never decide it. */
  subjectUserId?: string | null;
  context?: Context;
  /** Holders of this may decide without being an assigned approver. */
  overridePermission?: string;
  /** Who decides when the tenant has set up no chain, where the reporting line is not the right answer. */
  fallbackSteps?: Step[];
};

type Request = typeof approvalRequest.$inferSelect;

const listConfig: ListQueryConfig = {
  fields: {
    createdAt: approvalRequest.createdAt,
    title: approvalRequest.title,
  },
  searchFields: ['title'],
  defaultSort: { field: 'createdAt', direction: 'asc' },
};

const DECIDE_ANY = 'approvals:requests:decide';

@Injectable()
export class ApprovalsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly approvers: ApproversService,
    private readonly events: EventsService,
  ) {}

  /** Opens a request inside the owning module's transaction, so both exist or neither does. */
  async submit(tx: NodePgDatabase, tenant: TenantContext, input: Submission) {
    const chains = await tx
      .select()
      .from(approvalChain)
      .where(
        and(
          eq(approvalChain.subject, input.subject),
          eq(approvalChain.isActive, true),
        ),
      );
    const context = await this.approvers.context(
      tx,
      tenant,
      input.subjectUserId ?? tenant.userId,
      input.context ?? {},
    );
    const chain = pickChain(chains, context);
    const [request] = await tx
      .insert(approvalRequest)
      .values({
        subject: input.subject,
        subjectId: input.subjectId,
        title: input.title,
        subjectEmployeeId: input.subjectEmployeeId,
        subjectUserId: input.subjectUserId,
        requestedBy: tenant.userId,
        chainId: chain?.id,
        steps:
          !chain?.steps.length && input.fallbackSteps
            ? input.fallbackSteps
            : stepsFor(chain, context),
        overridePermission: input.overridePermission,
      })
      .returning();
    await this.assign(tx, tenant, request);
    return request;
  }

  /** Who a request is waiting on at its current step, read in the caller's transaction. */
  async assignees(tx: NodePgDatabase, requestId: string) {
    const rows = await tx
      .select({ userId: approvalAssignee.userId })
      .from(approvalAssignee)
      .where(eq(approvalAssignee.requestId, requestId));
    return rows.map((r) => r.userId);
  }

  async assignedTo(tx: NodePgDatabase, requestId: string, userId: string) {
    return (await this.assignees(tx, requestId)).includes(userId);
  }

  /** Withdraws the open request for a record, if there is one. */
  async withdraw(
    tx: NodePgDatabase,
    tenant: TenantContext,
    subject: string,
    subjectId: string,
  ) {
    const [row] = await tx
      .update(approvalRequest)
      .set({ status: 'cancelled' })
      .where(
        and(
          eq(approvalRequest.subject, subject),
          eq(approvalRequest.subjectId, subjectId),
          eq(approvalRequest.status, 'pending'),
        ),
      )
      .returning();
    if (row)
      await tx.insert(approvalAction).values({
        requestId: row.id,
        step: row.currentStep,
        action: 'cancel',
        actorId: tenant.userId,
      });
  }

  async openFor(tenant: TenantContext, subject: string, subjectId: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(approvalRequest)
        .where(
          and(
            eq(approvalRequest.subject, subject),
            eq(approvalRequest.subjectId, subjectId),
            eq(approvalRequest.status, 'pending'),
          ),
        ),
    );
    return row;
  }

  /** Which of these subjects the signed-in person was asked to decide. */
  async assignedToMe(tenant: TenantContext, subject: string, ids: string[]) {
    if (!ids.length) return new Set<string>();
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: approvalRequest.subjectId })
        .from(approvalRequest)
        .innerJoin(
          approvalAssignee,
          eq(approvalAssignee.requestId, approvalRequest.id),
        )
        .where(
          and(
            eq(approvalRequest.subject, subject),
            inArray(approvalRequest.subjectId, ids),
            assigneeIsMe(tenant.userId),
          ),
        ),
    );
    return new Set(rows.map((r) => r.id));
  }

  /** Approves or rejects the current step. The row lock makes a double click decide once. */
  async decide(
    tenant: TenantContext,
    id: string,
    decision: 'approve' | 'reject',
    note?: string,
  ) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [request] = await tx
          .select()
          .from(approvalRequest)
          .where(eq(approvalRequest.id, id))
          .for('update');
        assertFound(request, 'Approval request');
        const onBehalfOf = await this.assertMayDecide(tx, tenant, request);
        if (request.status !== 'pending')
          throw new ConflictException('Already decided');
        await tx.insert(approvalAction).values({
          requestId: id,
          step: request.currentStep,
          action: decision,
          actorId: tenant.userId,
          onBehalfOf,
          note,
        });
        const next = request.currentStep + 1;
        const moveOn = decision === 'approve' && next < request.steps.length;
        const [row] = await tx
          .update(approvalRequest)
          .set(
            moveOn
              ? { currentStep: next, stepStartedAt: new Date() }
              : { status: decision === 'approve' ? 'approved' : 'rejected' },
          )
          .where(eq(approvalRequest.id, id))
          .returning();
        if (moveOn) await this.assign(tx, tenant, row);
        else
          await this.events.publish(tx, {
            type: APPROVAL_DECIDED_EVENT,
            payload: {
              requestId: id,
              subject: row.subject,
              subjectId: row.subjectId,
              outcome: row.status,
            },
            actorId: tenant.userId,
          });
        return row;
      }),
    );
  }

  /** Requests waiting for the caller; holders of the override see every open one but their own. */
  inbox(tenant: TenantContext, query: InboxQueryDto) {
    const me = tenant.userId;
    const mine = sql`exists (select 1 from ${approvalAssignee}
      where ${approvalAssignee.requestId} = ${approvalRequest.id}
        and ${approvalAssignee.step} = ${approvalRequest.currentStep} and ${assigneeIsMe(me)})`;
    const overridable = this.overridableSql(tenant);
    const extra: SQL[] = [
      eq(approvalRequest.status, 'pending'),
      sql`(${mine} or ${overridable})`,
      sql`${approvalRequest.requestedBy} <> ${me}`,
      sql`${approvalRequest.subjectUserId} is distinct from ${me}`,
    ];
    if (query.subject) extra.push(eq(approvalRequest.subject, query.subject));
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, approvalRequest, query, listConfig, extra),
    );
  }

  /** The request with its history, for people who are part of it. */
  async find(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [request] = await db
        .select()
        .from(approvalRequest)
        .where(eq(approvalRequest.id, id));
      assertFound(request, 'Approval request');
      const actions = await db
        .select()
        .from(approvalAction)
        .where(eq(approvalAction.requestId, id))
        .orderBy(asc(approvalAction.createdAt));
      const assignees = await db
        .select()
        .from(approvalAssignee)
        .where(eq(approvalAssignee.requestId, id));
      const me = tenant.userId;
      const delegators = await delegatorsOf(db, me);
      const involved =
        request.requestedBy === me ||
        request.subjectUserId === me ||
        assignees.some((a) => a.userId === me || delegators.has(a.userId)) ||
        // Somebody who decided as a stand-in can still open it after the delegation has ended.
        actions.some((a) => a.actorId === me) ||
        this.overrides(tenant, request);
      if (!involved)
        throw new ForbiddenException('You are not part of this request');
      return { ...request, actions };
    });
  }

  /** Brings the stored approvers of one open request in line with the organisation as it is now. */
  async refresh(tx: NodePgDatabase, tenant: ApprovalTenant, request: Request) {
    await tx
      .delete(approvalAssignee)
      .where(
        and(
          eq(approvalAssignee.requestId, request.id),
          eq(approvalAssignee.step, request.currentStep),
          eq(approvalAssignee.escalated, false),
        ),
      );
    await this.assign(tx, tenant, request);
  }

  /** Call after a reporting line, login link or role changes, so inboxes show the right people. */
  reassignOpen(tenant: ApprovalTenant) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const open = await tx
          .select()
          .from(approvalRequest)
          .where(eq(approvalRequest.status, 'pending'))
          .for('update');
        for (const request of open) await this.refresh(tx, tenant, request);
      }),
    );
  }

  /** Where each of these requests stands, read in the caller's transaction. */
  async statuses(tx: NodePgDatabase, ids: string[]) {
    if (!ids.length) return new Map<string, string>();
    const rows = await tx
      .select({ id: approvalRequest.id, status: approvalRequest.status })
      .from(approvalRequest)
      .where(inArray(approvalRequest.id, ids));
    return new Map<string, string>(rows.map((r) => [r.id, r.status]));
  }

  /** The decisions taken on a request, oldest first, read in the caller's transaction. */
  history(tx: NodePgDatabase, requestId: string) {
    return tx
      .select({
        action: approvalAction.action,
        note: approvalAction.note,
        actorId: approvalAction.actorId,
        onBehalfOf: approvalAction.onBehalfOf,
        createdAt: approvalAction.createdAt,
      })
      .from(approvalAction)
      .where(eq(approvalAction.requestId, requestId))
      .orderBy(asc(approvalAction.createdAt));
  }

  /** What an event handler needs to know about a request, read in its own transaction. */
  async summary(tx: NodePgDatabase, id: string) {
    const [request] = await tx
      .select({
        title: approvalRequest.title,
        status: approvalRequest.status,
      })
      .from(approvalRequest)
      .where(eq(approvalRequest.id, id));
    const [last] = await tx
      .select({ note: approvalAction.note })
      .from(approvalAction)
      .where(
        and(
          eq(approvalAction.requestId, id),
          inArray(approvalAction.action, ['approve', 'reject']),
        ),
      )
      .orderBy(desc(approvalAction.step))
      .limit(1);
    return {
      title: request?.title,
      status: request?.status,
      note: last?.note ?? null,
    };
  }

  /** Adds the logins a rule resolves to as approvers of the request's current step. */
  async assign(
    tx: NodePgDatabase,
    tenant: ApprovalTenant,
    request: Request,
    escalation?: Step['escalateTo'],
  ) {
    const rule = escalation ?? request.steps[request.currentStep].approver;
    const users = (
      await this.approvers.resolve(tx, tenant, rule, request.subjectEmployeeId)
    ).filter((u) => u !== request.requestedBy && u !== request.subjectUserId);
    if (users.length)
      await tx
        .insert(approvalAssignee)
        .values(
          users.map((userId) => ({
            requestId: request.id,
            step: request.currentStep,
            userId,
            escalated: !!escalation,
          })),
        )
        .onConflictDoNothing();
    return users;
  }

  /**
   * Checked against the organisation as it is now, not as it was when the step started. Returns whom the caller
   * is standing in for, or null when the right is their own. An override is never delegated.
   */
  private async assertMayDecide(
    tx: NodePgDatabase,
    tenant: TenantContext,
    request: Request,
  ): Promise<string | null> {
    const me = tenant.userId;
    if (me === request.requestedBy || me === request.subjectUserId)
      throw new ForbiddenException('You cannot decide your own request');
    if (this.overrides(tenant, request)) return null;
    const current = await this.approvers.resolve(
      tx,
      tenant,
      request.steps[request.currentStep].approver,
      request.subjectEmployeeId,
    );
    if (current.includes(me)) return null;
    const escalated = (
      await tx
        .select({ userId: approvalAssignee.userId })
        .from(approvalAssignee)
        .where(
          and(
            eq(approvalAssignee.requestId, request.id),
            eq(approvalAssignee.step, request.currentStep),
            eq(approvalAssignee.escalated, true),
          ),
        )
    ).map((r) => r.userId);
    if (escalated.includes(me)) return null;
    // Nobody may approve their own request through a stand-in.
    const delegators = await delegatorsOf(tx, me);
    delegators.delete(request.requestedBy);
    if (request.subjectUserId) delegators.delete(request.subjectUserId);
    const standingFor = [...current, ...escalated].find((u) =>
      delegators.has(u),
    );
    if (!standingFor)
      throw new ForbiddenException('This request is not yours to decide');
    return standingFor;
  }

  private overrides(tenant: TenantContext, request: Request) {
    return (
      permits(tenant, DECIDE_ANY) ||
      (!!request.overridePermission &&
        permits(tenant, request.overridePermission))
    );
  }

  /** SQL form of `overrides`, so the inbox is filtered and paged by the database. */
  private overridableSql(tenant: TenantContext): SQL {
    if (permits(tenant, DECIDE_ANY)) return sql`true`;
    const held = [...tenant.permissions];
    if (!held.length) return sql`false`;
    const column = approvalRequest.overridePermission;
    return sql`(${column} in ${held} or split_part(${column}, ':', 1) || ':*' in ${held})`;
  }
}
