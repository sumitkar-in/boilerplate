import { ConflictException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import {
  DRAFT_APPROVAL_SUBJECT,
  VOUCHER_DRAFT_KINDS,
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
 * Which manual voucher kinds need approval (ADR 0127). Turning approval on applies at once; turning it off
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

  async put(tenant: TenantContext, kinds: VoucherDraftKind[]) {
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
        const now = VOUCHER_DRAFT_KINDS.filter(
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

  async kinds(db: NodePgDatabase): Promise<VoucherDraftKind[]> {
    return (await this.read(db)).draftApprovalKinds;
  }

  /**
   * The direct posting route must not be a way round approval. While it is on for any kind, the kinds that
   * cannot be drafted are refused there too, so journal lines cannot be posted under a sales or note type.
   */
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
