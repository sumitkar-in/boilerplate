import { ForbiddenException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import type { BranchScope } from '../../core/org';
import { acBankAccount, acBankAccountBranch } from './entities/bank-account';

/**
 * The account, for work that covers all of it (statements, matching, reconciliation). A user limited to some
 * branches may do that only when the account is limited to branches they all have (ADR 0096).
 */
export async function wholeAccount(
  db: NodePgDatabase,
  scope: BranchScope,
  id: string,
) {
  const [account] = await db
    .select()
    .from(acBankAccount)
    .where(eq(acBankAccount.id, id));
  assertFound(account, 'Bank account');
  if (scope !== null) {
    const branches = await db
      .select()
      .from(acBankAccountBranch)
      .where(eq(acBankAccountBranch.bankAccountId, id));
    const own = new Set(scope);
    if (!branches.length || branches.some((b) => !own.has(b.branchId)))
      throw new ForbiddenException(
        'This account is used by branches you do not have access to',
      );
  }
  return account;
}
