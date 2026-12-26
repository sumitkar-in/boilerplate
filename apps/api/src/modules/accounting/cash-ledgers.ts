import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { classOf, type FlowGroup } from './domain/cash-flow';
import { acBankAccount } from './entities/bank-account';
import { acGroup } from './entities/group';
import { acLedger } from './entities/ledger';

export type CashLedger = { id: string; name: string; overdraft: boolean };

/**
 * The ledgers that hold money: those in a group classed as cash for the cash flow statement, and those behind a
 * registered bank account. An overdraft or cash credit account is marked, since it may go below zero.
 */
export async function cashLedgers(tx: NodePgDatabase): Promise<CashLedger[]> {
  const groups = await tx.select().from(acGroup);
  // The class column only ever holds a CashFlowClass (checked when it is written).
  const byId = new Map(groups.map((g) => [g.id, g as FlowGroup]));
  const banks = await tx
    .select({
      ledgerId: acBankAccount.ledgerId,
      type: acBankAccount.accountType,
    })
    .from(acBankAccount);
  const bankType = new Map(banks.map((b) => [b.ledgerId, b.type]));
  const ledgers = await tx.select().from(acLedger).orderBy(acLedger.name);
  return ledgers
    .filter(
      (l) =>
        l.isActive &&
        (bankType.has(l.id) || classOf(l.groupId, byId) === 'cash'),
    )
    .map((l) => ({
      id: l.id,
      name: l.name,
      overdraft: ['overdraft', 'cash_credit'].includes(
        bankType.get(l.id) ?? '',
      ),
    }));
}
