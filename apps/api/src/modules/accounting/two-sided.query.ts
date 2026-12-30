import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { TwoSided } from './domain/statements';
import { acBankAccount } from './entities/bank-account';
import { acParty } from './entities/party';

/** The ledgers of parties and bank accounts, by what they are. */
export async function twoSidedLedgers(db: NodePgDatabase) {
  const parties = await db
    .select({
      receivable: acParty.receivableLedgerId,
      payable: acParty.payableLedgerId,
    })
    .from(acParty);
  const banks = await db
    .select({ ledgerId: acBankAccount.ledgerId })
    .from(acBankAccount);
  const kinds = new Map<string, TwoSided>();
  for (const p of parties) {
    if (p.receivable) kinds.set(p.receivable, 'receivable');
    if (p.payable) kinds.set(p.payable, 'payable');
  }
  for (const b of banks) kinds.set(b.ledgerId, 'bank');
  return kinds;
}
