import { ApprovalsService } from '../../core/approvals';
import { Injectable } from '@nestjs/common';
import { DraftApprovalService } from './draft-approval.service';
import { PeriodsService } from './periods.service';
import { VoucherDraftsService } from './voucher-drafts.service';
import type { TenantContext } from '../../core/tenants/tenant-context';

const SHOWN = 100;

export type PendingItem = {
  type: 'voucher-draft' | 'draft-approval' | 'period-lock';
  id: string;
  /** What to decide it through: the core approval request, or the lock request. */
  requestId: string;
  kind: string;
  date: string | null;
  totalMinor: string | null;
  currency: string | null;
  mine: boolean;
  canDecide: boolean;
  history: { action: string; note: string | null; createdAt: Date }[];
};

/** Everything in accounting that is waiting for somebody to say yes or no. */
@Injectable()
export class ApprovalCentreService {
  constructor(
    private readonly drafts: VoucherDraftsService,
    private readonly settings: DraftApprovalService,
    private readonly periods: PeriodsService,
    private readonly approvals: ApprovalsService,
  ) {}

  async pending(tenant: TenantContext): Promise<PendingItem[]> {
    const [waiting, approval, locks] = await Promise.all([
      this.drafts.findAll(tenant, {
        limit: SHOWN,
        filters: [{ field: 'status', operator: 'equals', value: 'submitted' }],
      }),
      this.settings.get(tenant),
      this.periods.get(tenant, { limit: SHOWN }),
    ]);
    const items: PendingItem[] = [];
    for (const row of waiting.rows) {
      const { history } = await this.drafts.findOne(tenant, row.id);
      items.push({
        type: 'voucher-draft',
        id: row.id,
        requestId: row.approvalRequestId!,
        kind: row.kind,
        date: row.voucherDate,
        totalMinor: row.totalMinor,
        currency: row.currency,
        mine: row.isMine,
        canDecide: row.canDecide,
        history,
      });
    }
    // Only somebody who is part of the request may read it: for anyone else it is simply not theirs.
    const asked = approval.pending
      ? await this.approvals
          .find(tenant, approval.pending.requestId)
          .catch(() => null)
      : null;
    if (approval.pending)
      items.push({
        type: 'draft-approval',
        id: approval.pending.requestId,
        requestId: approval.pending.requestId,
        kind: approval.pending.kinds.join(', ') || 'none',
        date: null,
        totalMinor: null,
        currency: null,
        mine: asked?.requestedBy === tenant.userId,
        canDecide: approval.pending.canDecide,
        history: (asked?.actions ?? []).map((a) => ({
          action: a.action,
          note: a.note,
          createdAt: a.createdAt,
        })),
      });
    for (const r of locks.requests.filter((x) => x.status === 'pending'))
      items.push({
        type: 'period-lock',
        id: r.id,
        requestId: r.id,
        kind: r.kind,
        date: r.requestedAt.toISOString().slice(0, 10),
        totalMinor: null,
        currency: null,
        mine: r.mine,
        canDecide: r.canDecide,
        history: [],
      });
    return items;
  }
}
