import { BadRequestException } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertBankUsable, BankRuleError } from './domain/bank-account';
import { acBankAccount, acBankAccountBranch } from './entities/bank-account';

/** Applies each touched bank account's rules to a voucher about to be posted. */
export async function assertBankAccounts(
  tx: NodePgDatabase,
  ledgerIds: string[],
  branchId: string | undefined,
): Promise<void> {
  const accounts = await tx
    .select()
    .from(acBankAccount)
    .where(inArray(acBankAccount.ledgerId, ledgerIds));
  if (!accounts.length) return;
  const allowed = await tx
    .select()
    .from(acBankAccountBranch)
    .where(
      inArray(
        acBankAccountBranch.bankAccountId,
        accounts.map((a) => a.id),
      ),
    );
  for (const a of accounts) {
    try {
      assertBankUsable(
        {
          name: a.name,
          isActive: a.isActive,
          branchIds: allowed
            .filter((b) => b.bankAccountId === a.id)
            .map((b) => b.branchId),
        },
        branchId,
      );
    } catch (e) {
      if (e instanceof BankRuleError) throw new BadRequestException(e.message);
      throw e;
    }
  }
}
