import { and, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { AttachmentSubject } from '@boilerplate/contracts';
import { assertFound } from '../../core/common/crud/crud.helpers';
import type { BranchScope } from '../../core/org';
import { scopeCondition } from './branch-scope';
import { acVoucher } from './entities/voucher';
import { acVoucherDraft } from './entities/voucher-draft';

/**
 * The voucher or draft that files and comments hang from, only if it is in the caller's branches. A draft row
 * is locked against status changes until the transaction ends.
 */
export async function recordSubject(
  db: NodePgDatabase,
  type: AttachmentSubject,
  id: string,
  scope: BranchScope,
) {
  if (type === 'voucher') {
    const [voucher] = await db
      .select({ id: acVoucher.id })
      .from(acVoucher)
      .where(
        and(eq(acVoucher.id, id), scopeCondition(acVoucher.branchId, scope)),
      );
    assertFound(voucher, 'Voucher');
    return { status: undefined, createdBy: undefined };
  }
  const [draft] = await db
    .select({
      status: acVoucherDraft.status,
      createdBy: acVoucherDraft.createdBy,
    })
    .from(acVoucherDraft)
    .where(
      and(
        eq(acVoucherDraft.id, id),
        scopeCondition(acVoucherDraft.branchId, scope),
      ),
    )
    .for('share');
  return assertFound(draft, 'Voucher draft');
}
