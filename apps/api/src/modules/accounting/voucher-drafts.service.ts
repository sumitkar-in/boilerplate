import type { DraftDocument } from './entities/voucher-draft';
import type { DraftKind } from '@boilerplate/contracts';
import type { DocumentDraftKind } from '@boilerplate/contracts';
import { assertNotBackdated } from './backdating-check';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
} from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { ApprovalsService, permits } from '../../core/approvals';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService } from '../../core/org';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  VOUCHER_DRAFT_KINDS,
  VOUCHER_DRAFT_SUBJECT,
  type VoucherDraftKind,
} from '@boilerplate/contracts';
import type { VoucherDraftBulkAction } from '@boilerplate/contracts';
import { scopeCondition } from './branch-scope';
import { DraftApprovalService } from './draft-approval.service';
import {
  DraftDocumentsService,
  type DocumentRequest,
  type DraftTenant,
} from './draft-documents.service';
import { VoucherRuleError, validateVoucher } from './domain/voucher';
import type { VoucherDraftDto } from './dto/voucher-draft.dto';
import {
  acVoucherDraft,
  type VoucherDraftPayload,
} from './entities/voucher-draft';
import { acVoucherType } from './entities/voucher-type';
import { PostingService, type PostResult } from './posting.service';
import { toPostInput } from './voucher-input';

export type VoucherDraftRow = typeof acVoucherDraft.$inferSelect;

/** The source a voucher posted from a draft carries, so each can be found from the other. */
export const DRAFT_SOURCE_TYPE = 'accounting.voucher-draft';
export const draftPostingKey = (id: string) => `voucher-draft:${id}`;

const EDITABLE = ['draft', 'rejected', 'failed'] as const;
export const isEditable = (status: VoucherDraftRow['status']) =>
  (EDITABLE as readonly string[]).includes(status);

export const draftToApi = (d: VoucherDraftRow) => ({
  ...d,
  totalMinor: d.totalMinor.toString(),
});

const LIST_CONFIG: ListQueryConfig = {
  fields: {
    kind: acVoucherDraft.kind,
    status: acVoucherDraft.status,
    voucherDate: acVoucherDraft.voucherDate,
    totalMinor: acVoucherDraft.totalMinor,
    createdBy: acVoucherDraft.createdBy,
    voucherId: acVoucherDraft.voucherId,
    createdAt: acVoucherDraft.createdAt,
  },
  searchFields: ['failureReason'],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

/**
 * Vouchers that are not posted yet (ADR 0128). Nothing here touches a balance: posting goes through
 * PostingService, once, with a key derived from the draft. Only the creator edits or submits a draft, so
 * nobody can change someone else's entry and then approve it.
 */
@Injectable()
export class VoucherDraftsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly posting: PostingService,
    private readonly approvals: ApprovalsService,
    private readonly required: DraftApprovalService,
    private readonly documents: DraftDocumentsService,
  ) {}

  async findAll(tenant: TenantContext, query: ListQueryDto = {}) {
    const limited = scopeCondition(
      acVoucherDraft.branchId,
      await this.access.scope(tenant),
    );
    const page = await this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(
        db,
        acVoucherDraft,
        query,
        LIST_CONFIG,
        limited ? [limited] : [],
      ),
    );
    const mine = await this.decidable(tenant);
    return { ...page, rows: page.rows.map((r) => this.view(tenant, r, mine)) };
  }

  /** A draft outside the caller's branches reads as not found. */
  async findOne(tenant: TenantContext, id: string) {
    const scope = await this.access.scope(tenant);
    const { row, history } = await this.tenantDb.withTenantDb(
      tenant,
      async (db) => {
        const [found] = await db
          .select()
          .from(acVoucherDraft)
          .where(
            and(
              eq(acVoucherDraft.id, id),
              scopeCondition(acVoucherDraft.branchId, scope),
            ),
          );
        const history = found?.approvalRequestId
          ? await this.approvals.history(db, found.approvalRequestId)
          : [];
        return { row: found, history };
      },
    );
    const draft = assertFound(row, 'Voucher draft');
    const { document } = draft.payload;
    return {
      ...this.view(tenant, draft, await this.decidable(tenant)),
      history,
      needsApproval: await this.tenantDb.withTenantDb(tenant, (db) =>
        this.required.needs(db, draft.kind, document),
      ),
      about: document
        ? await this.tenantDb.withTenantDb(tenant, (db) =>
            this.documents.describe(db, document),
          )
        : undefined,
    };
  }

  /**
   * Sends a balanced draft for approval. The creator is the subject of the request, so they can never decide
   * it. The title carries no narration: it is shown in inboxes and reminders.
   */
  submit(tenant: TenantContext, id: string) {
    return this.inLockedDraft(tenant, id, (tx, draft) =>
      this.submitWithin(tenant, tx, draft),
    );
  }

  private async submitWithin(
    tenant: TenantContext,
    tx: NodePgDatabase,
    draft: VoucherDraftRow,
  ) {
    this.assertCreator(tenant, draft);
    this.assertEditable(draft);
    await this.access.assertCanPost(tenant, draft.branchId);
    if (!(await this.required.needs(tx, draft.kind, draft.payload.document)))
      throw new ConflictException(
        `A ${draft.kind} voucher needs no approval: post it`,
      );
    if (!draft.payload.document) this.assertBalanced(draft);
    await assertNotBackdated(tx, draft.voucherDate);
    const request = await this.approvals.submit(tx, tenant, {
      subject: VOUCHER_DRAFT_SUBJECT,
      subjectId: draft.id,
      title: `${draft.kind} voucher dated ${draft.voucherDate}`,
      subjectUserId: draft.createdBy,
      context: {
        kind: draft.kind,
        branchId: draft.branchId,
        totalMinor: draft.totalMinor.toString(),
      },
      overridePermission: 'accounting:vouchers:approve',
    });
    const [row] = await tx
      .update(acVoucherDraft)
      .set({
        status: 'submitted',
        approvalRequestId: request.id,
        failureReason: null,
      })
      .where(eq(acVoucherDraft.id, draft.id))
      .returning();
    return draftToApi(row);
  }

  /**
   * The same single-draft methods, one after another, so every rule applies to each. A refusal is reported for
   * its draft and the rest carry on.
   */
  async bulk(
    tenant: TenantContext,
    action: VoucherDraftBulkAction,
    ids: string[],
  ) {
    const needed = {
      submit: 'accounting:voucher-drafts:update',
      post: 'accounting:vouchers:create',
      cancel: 'accounting:voucher-drafts:delete',
    }[action];
    if (!permits(tenant, needed))
      throw new ForbiddenException(`Requires permission: ${needed}`);
    const results: Array<{ id: string; ok: boolean; message?: string }> = [];
    for (const id of ids) {
      try {
        await this[action](tenant, id);
        results.push({ id, ok: true });
      } catch (e) {
        if (!(e instanceof HttpException)) throw e;
        results.push({ id, ok: false, message: e.message });
      }
    }
    return { results };
  }

  async create(tenant: TenantContext, dto: VoucherDraftDto) {
    await this.access.assertCanPost(tenant, dto.branchId);
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .insert(acVoucherDraft)
        .values({
          ...(await this.columnsOf(db, dto)),
          createdBy: tenant.userId,
        })
        .returning();
      return draftToApi(row);
    });
  }

  async update(tenant: TenantContext, id: string, dto: VoucherDraftDto) {
    await this.access.assertCanPost(tenant, dto.branchId);
    return this.inLockedDraft(tenant, id, async (tx, draft) => {
      this.assertCreator(tenant, draft);
      this.assertEditable(draft);
      if (draft.payload.document)
        throw new ConflictException(
          'A note or write-off is not edited: cancel it and raise it again',
        );
      const [row] = await tx
        .update(acVoucherDraft)
        .set({
          ...(await this.columnsOf(tx, dto)),
          status: 'draft',
          approvalRequestId: null,
          failureReason: null,
        })
        .where(eq(acVoucherDraft.id, id))
        .returning();
      return draftToApi(row);
    });
  }

  /** Terminal. The creator or an approver may cancel; a posted voucher is reversed, never cancelled. */
  cancel(tenant: TenantContext, id: string) {
    return this.inLockedDraft(tenant, id, async (tx, draft) => {
      if (draft.status === 'cancelled') return draftToApi(draft);
      if (!permits(tenant, 'accounting:vouchers:approve'))
        this.assertCreator(tenant, draft);
      if (draft.status === 'posted')
        throw new ConflictException(
          'A posted voucher cannot be cancelled: reverse it instead',
        );
      if (draft.status === 'submitted')
        await this.approvals.withdraw(tx, tenant, VOUCHER_DRAFT_SUBJECT, id);
      const [row] = await tx
        .update(acVoucherDraft)
        .set({ status: 'cancelled' })
        .where(eq(acVoucherDraft.id, id))
        .returning();
      return draftToApi(row);
    });
  }

  /** Posts a draft that needs no approval. Posting an already posted draft returns it unchanged. */
  async post(tenant: TenantContext, id: string) {
    let posted: PostResult | undefined;
    const result = await this.inLockedDraft(tenant, id, async (tx, draft) => {
      if (draft.status === 'posted') return draftToApi(draft);
      this.assertEditable(draft);
      await this.access.assertCanPost(tenant, draft.branchId);
      if (await this.required.needs(tx, draft.kind, draft.payload.document))
        throw new ConflictException(
          `A ${draft.kind} voucher needs approval: submit it`,
        );
      if (!draft.payload.document) this.assertBalanced(draft);
      await assertNotBackdated(tx, draft.voucherDate);
      posted = await this.postDraft(tenant, tx, draft);
      return draftToApi(await this.markPosted(tx, id, posted.voucher.id));
    });
    if (posted) await this.posting.auditPosted(tenant, posted);
    return result;
  }

  private view(
    tenant: TenantContext,
    draft: VoucherDraftRow,
    decidable: Set<string>,
  ) {
    return {
      ...draftToApi(draft),
      isMine: draft.createdBy === tenant.userId,
      canDecide:
        draft.status === 'submitted' &&
        decidable.has(draft.approvalRequestId ?? ''),
    };
  }

  /** The draft requests waiting for the caller. */
  private async decidable(tenant: TenantContext) {
    const inbox = await this.approvals.inbox(tenant, {
      subject: VOUCHER_DRAFT_SUBJECT,
    });
    return new Set(inbox.rows.map((r) => r.id));
  }

  /** A note or write-off, checked as if posted, saved, and sent for approval where its kind needs it. */
  async raise(tenant: TenantContext, given: DocumentRequest) {
    const prior = await this.raised(tenant, given.idempotencyKey);
    if (prior) return prior;
    const checked = await this.documents.check(tenant, given);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':ac-draft-key:' || ${given.idempotencyKey}))`,
        );
        const again = await this.findByKey(tx, given.idempotencyKey);
        if (again) return draftToApi(again);
        const [row] = await tx
          .insert(acVoucherDraft)
          .values({
            ...checked,
            kind: given.kind,
            voucherDate: given.date,
            payload: {
              voucherTypeId: '',
              voucherDate: given.date,
              currency: checked.currency,
              narration: given.narration,
              lines: [],
              document: given.document,
              clientKey: given.idempotencyKey,
            },
            createdBy: tenant.userId,
          })
          .returning();
        // An entry that needs no approval stays a draft to post; any other kind is refused by submit,
        // and the insert goes with it.
        const entry =
          given.document.type === 'expense' || given.document.type === 'income';
        if (
          entry &&
          !(await this.required.needs(tx, given.kind, given.document))
        )
          return draftToApi(row);
        return this.submitWithin(tenant, tx, row);
      }),
    );
  }

  /** Replaces an entry that is not waiting or posted; it goes back to draft. */
  async revise(tenant: TenantContext, id: string, given: DocumentRequest) {
    const checked = await this.documents.check(tenant, given);
    return this.inLockedDraft(tenant, id, async (tx, draft) => {
      this.assertCreator(tenant, draft);
      this.assertEditable(draft);
      if (draft.kind !== given.kind)
        throw new ConflictException(`That draft is not an ${given.kind} entry`);
      const [row] = await tx
        .update(acVoucherDraft)
        .set({
          ...checked,
          voucherDate: given.date,
          payload: {
            ...draft.payload,
            voucherDate: given.date,
            currency: checked.currency,
            narration: given.narration,
            document: given.document,
          },
          status: 'draft',
          approvalRequestId: null,
          failureReason: null,
        })
        .where(eq(acVoucherDraft.id, id))
        .returning();
      return draftToApi(row);
    });
  }

  /** Sends a fresh draft on its way: to approval where its kind needs it, else into the books. */
  async finish(
    tenant: TenantContext,
    draft: { id: string; kind: DraftKind; status: string },
    document?: DraftDocument,
  ) {
    if (draft.status !== 'draft') return;
    const needs = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.required.needs(db, draft.kind, document),
    );
    if (needs) await this.submit(tenant, draft.id);
    else await this.post(tenant, draft.id);
  }

  /**
   * A plain voucher drafted and sent on its way inside the caller's transaction. Audit a returned posting
   * after the commit.
   */
  async moveWithin(
    tenant: TenantContext,
    tx: NodePgDatabase,
    kind: DraftKind,
    payload: VoucherDraftPayload,
  ): Promise<{ id: string; posted?: PostResult }> {
    const [row] = await tx
      .insert(acVoucherDraft)
      .values({
        ...(await this.totals(tenant, payload)),
        kind,
        voucherDate: payload.voucherDate,
        payload,
        createdBy: tenant.userId,
      })
      .returning();
    if (await this.required.needs(tx, kind)) {
      await this.submitWithin(tenant, tx, row);
      return { id: row.id };
    }
    await assertNotBackdated(tx, row.voucherDate);
    const posted = await this.postDraft(tenant, tx, row);
    await this.markPosted(tx, row.id, posted.voucher.id);
    return { id: row.id, posted };
  }

  /** A new draft with a template's contents, once per key. */
  async fromTemplate(
    tenant: TenantContext,
    kind: DraftKind,
    template: VoucherDraftPayload,
    date: string,
    key: string,
  ) {
    const prior = await this.raised(tenant, key);
    if (prior) return prior;
    const payload = { ...template, voucherDate: date, clientKey: key };
    const { document, narration } = payload;
    const columns = document
      ? await this.documents.check(tenant, {
          kind: kind as DocumentDraftKind,
          idempotencyKey: key,
          date,
          narration,
          document,
        })
      : await this.totals(tenant, payload);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await tx.execute(
          sql`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':ac-draft-key:' || ${key}))`,
        );
        const again = await this.findByKey(tx, key);
        if (again) return draftToApi(again);
        const [row] = await tx
          .insert(acVoucherDraft)
          .values({
            ...columns,
            kind,
            voucherDate: date,
            payload,
            createdBy: tenant.userId,
          })
          .returning();
        return draftToApi(row);
      }),
    );
  }

  /** What a plain voucher draft would hold as its amount, currency and branch, after the branch check. */
  private async totals(tenant: TenantContext, payload: VoucherDraftPayload) {
    await this.access.assertCanPost(tenant, payload.branchId);
    const totalMinor = payload.lines
      .filter((l) => l.side === 'debit')
      .reduce((sum, l) => sum + BigInt(l.minor), 0n);
    return {
      totalMinor,
      currency: payload.currency,
      branchId: payload.branchId,
    };
  }

  private async raised(tenant: TenantContext, key: string) {
    const row = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.findByKey(db, key),
    );
    return row ? draftToApi(row) : undefined;
  }

  private async findByKey(db: NodePgDatabase, key: string) {
    const [row] = await db
      .select()
      .from(acVoucherDraft)
      .where(sql`${acVoucherDraft.payload} ->> 'clientKey' = ${key}`)
      .limit(1);
    return row;
  }

  /** The voucher is recorded as created by whoever drafted it. */
  postDraft(tenant: DraftTenant, tx: NodePgDatabase, draft: VoucherDraftRow) {
    if (draft.payload.document)
      return this.documents.postWithin(
        { ...tenant, userId: draft.createdBy },
        tx,
        draft,
      );
    return this.posting.postWithin(tx, {
      ...toPostInput(draft.payload, draftPostingKey(draft.id)),
      source: { type: DRAFT_SOURCE_TYPE, id: draft.id },
      actorId: draft.createdBy,
    });
  }

  async markPosted(tx: NodePgDatabase, id: string, voucherId: string) {
    const [row] = await tx
      .update(acVoucherDraft)
      .set({ status: 'posted', voucherId, failureReason: null })
      .where(eq(acVoucherDraft.id, id))
      .returning();
    return row;
  }

  /** Runs `work` in one transaction holding the draft's row lock, after the branch check. */
  async inLockedDraft<T>(
    tenant: TenantContext,
    id: string,
    work: (tx: NodePgDatabase, draft: VoucherDraftRow) => Promise<T>,
  ): Promise<T> {
    const scope = await this.access.scope(tenant);
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [draft] = await tx
          .select()
          .from(acVoucherDraft)
          .where(
            and(
              eq(acVoucherDraft.id, id),
              scopeCondition(acVoucherDraft.branchId, scope),
            ),
          )
          .for('update');
        return work(tx, assertFound(draft, 'Voucher draft'));
      }),
    );
  }

  assertCreator(tenant: TenantContext, draft: VoucherDraftRow) {
    if (draft.createdBy !== tenant.userId)
      throw new ForbiddenException(
        'Only the person who drafted it may do this',
      );
  }

  assertEditable(draft: VoucherDraftRow) {
    if (!isEditable(draft.status))
      throw new ConflictException(`A ${draft.status} draft cannot be changed`);
  }

  /** Debits must equal credits before a draft is posted or sent for approval; a saved draft may not yet. */
  assertBalanced(draft: VoucherDraftRow) {
    try {
      validateVoucher(toPostInput(draft.payload, '').lines);
    } catch (e) {
      if (e instanceof VoucherRuleError)
        throw new BadRequestException(e.message);
      throw e;
    }
  }

  /** The kind comes from the voucher type, never from the client. */
  private async columnsOf(db: NodePgDatabase, dto: VoucherDraftDto) {
    const [type] = await db
      .select({ kind: acVoucherType.kind })
      .from(acVoucherType)
      .where(eq(acVoucherType.id, dto.voucherTypeId));
    assertFound(type, 'Voucher type');
    if (!(VOUCHER_DRAFT_KINDS as readonly string[]).includes(type.kind))
      throw new BadRequestException(
        `Only ${VOUCHER_DRAFT_KINDS.join(', ')} vouchers can be drafted`,
      );
    // A plain object: the DTO classes do not belong in the jsonb column.
    const payload = JSON.parse(JSON.stringify(dto)) as VoucherDraftPayload;
    return {
      kind: type.kind as VoucherDraftKind,
      voucherDate: dto.voucherDate,
      totalMinor: dto.lines.reduce(
        (sum, l) => (l.side === 'debit' ? sum + BigInt(l.minor) : sum),
        0n,
      ),
      currency: dto.currency,
      branchId: dto.branchId ?? null,
      payload,
    };
  }
}
