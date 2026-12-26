import type { DraftDocument } from './entities/voucher-draft';
import { ConflictException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  DRAFT_APPROVAL_SUBJECT,
  APPROVAL_KINDS,
  VOUCHER_DRAFT_KINDS,
  type ApprovalKind,
  type DraftKind,
  type VoucherDraftKind,
} from '@boilerplate/contracts';
import { ApprovalsService } from '../../core/approvals';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { acSettings } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';

const APPROVE_SETTINGS = 'accounting:periods:approve';

/**
 * Which manual voucher kinds need approval (ADR 0128). Turning approval on applies at once; turning it off
 * needs a second person, or one administrator could switch the check off and act alone.
 */
@Injectable()
export class DraftApprovalService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly approvals: ApprovalsService,
  ) {}

  async get(tenant: TenantContext) {
    const settings = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.read(db),
    );
    const pending = settings.draftApprovalPending;
    const decidable =
      pending &&
      (await this.approvals.inbox(tenant, { subject: DRAFT_APPROVAL_SUBJECT }));
    return {
      kinds: settings.draftApprovalKinds,
      pending: pending
        ? {
            requestId: pending.requestId,
            kinds: pending.kinds,
            canDecide: !!decidable?.rows.some(
              (r) => r.id === pending.requestId,
            ),
          }
        : null,
    };
  }

  async put(tenant: TenantContext, kinds: ApprovalKind[]) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [settings] = await tx.select().from(acSettings).for('update');
        const current = settings.draftApprovalKinds;
        const pending = settings.draftApprovalPending;
        if (pending)
          await this.approvals.withdraw(
            tx,
            tenant,
            DRAFT_APPROVAL_SUBJECT,
            pending.subjectId,
          );
        const now = APPROVAL_KINDS.filter(
          (k) => current.includes(k) || kinds.includes(k),
        );
        let next: typeof pending = null;
        if (now.some((k) => !kinds.includes(k))) {
          const subjectId = randomUUID();
          const request = await this.approvals.submit(tx, tenant, {
            subject: DRAFT_APPROVAL_SUBJECT,
            subjectId,
            title: 'Voucher approval settings',
            overridePermission: APPROVE_SETTINGS,
          });
          next = { requestId: request.id, subjectId, kinds };
        }
        await tx
          .update(acSettings)
          .set({ draftApprovalKinds: now, draftApprovalPending: next });
      }),
    );
    return this.get(tenant);
  }

  /** Applies the decision on a waiting removal; a stale or withdrawn request is ignored. */
  async decided(tx: NodePgDatabase, requestId: string, approved: boolean) {
    const [settings] = await tx.select().from(acSettings).for('update');
    const pending = settings.draftApprovalPending;
    if (pending?.requestId !== requestId) return;
    await tx.update(acSettings).set({
      draftApprovalPending: null,
      ...(approved ? { draftApprovalKinds: pending.kinds } : {}),
    });
  }

  async kinds(db: NodePgDatabase): Promise<ApprovalKind[]> {
    return (await this.read(db)).draftApprovalKinds;
  }

  /**
   * The direct posting route must not be a way round approval. While it is on for any kind, the kinds that
   * cannot be drafted are refused there too, so journal lines cannot be posted under a sales or note type.
   */
  /** Whether a draft of this kind must be approved. A write-off always must. */
  async needs(db: NodePgDatabase, kind: DraftKind, document?: DraftDocument) {
    if (kind === 'write_off') return true;
    const required = await this.kinds(db);
    if (required.includes(kind)) return true;
    // Money moving at once is a payment or receipt, whatever the entry is called.
    if (document?.type === 'expense' && document.input.paidFromLedgerId)
      return required.includes('payment');
    if (document?.type === 'income' && document.input.receivedIntoLedgerId)
      return required.includes('receipt');
    return false;
  }

  async requires(tenant: TenantContext, kind: ApprovalKind) {
    return this.tenantDb.withTenantDb(tenant, async (db) =>
      (await this.kinds(db)).includes(kind),
    );
  }

  /** Refuses to post a note outright while its kind is under approval. */
  async assertDocumentPost(tenant: TenantContext, kind: ApprovalKind) {
    if (await this.requires(tenant, kind))
      throw new ConflictException(
        `A ${kind.replace('_', ' ')} needs approval: submit it for approval`,
      );
  }

  async assertDirectPost(tenant: TenantContext, voucherTypeId: string) {
    await this.tenantDb.withTenantDb(tenant, async (db) => {
      const required = await this.kinds(db);
      if (!required.length) return;
      const [type] = await db
        .select({ kind: acVoucherType.kind })
        .from(acVoucherType)
        .where(eq(acVoucherType.id, voucherTypeId));
      const { kind } = assertFound(type, 'Voucher type');
      const draftable = (VOUCHER_DRAFT_KINDS as readonly string[]).includes(
        kind,
      );
      if (draftable && !required.includes(kind as VoucherDraftKind)) return;
      throw new ConflictException(
        draftable
          ? `A ${kind} voucher needs approval: save it as a draft and submit it`
          : 'This voucher type cannot be posted directly while voucher approval is on',
      );
    });
  }

  /** A paid-now expense posts a payment voucher. */
  async assertPaidExpense(tenant: TenantContext) {
    const required = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.kinds(db),
    );
    if (required.includes('payment'))
      throw new ConflictException(
        'Payments need approval: book the expense on credit, then draft the payment',
      );
  }

  private async read(db: NodePgDatabase) {
    const [settings] = await db.select().from(acSettings);
    return settings;
  }
}
