import { eq, or } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { acBankAccount } from './entities/bank-account';
import { acParty } from './entities/party';
import { acSystemLedger } from './entities/settings-maps';
import { acTaxLedgerMap } from './entities/tax';
import { acWithholdingSection } from './entities/withholding';

/** What something else posts to this ledger automatically, or null. Such a ledger cannot be switched off. */
export async function ledgerUse(
  db: Pick<NodePgDatabase, 'select'>,
  ledgerId: string,
): Promise<string | null> {
  const uses = [
    [
      'a party',
      db
        .select({ id: acParty.id })
        .from(acParty)
        .where(
          or(
            eq(acParty.receivableLedgerId, ledgerId),
            eq(acParty.payableLedgerId, ledgerId),
          ),
        ),
    ],
    [
      'a bank account',
      db
        .select({ id: acBankAccount.id })
        .from(acBankAccount)
        .where(eq(acBankAccount.ledgerId, ledgerId)),
    ],
    [
      'a system role in Settings',
      db
        .select({ id: acSystemLedger.role })
        .from(acSystemLedger)
        .where(eq(acSystemLedger.ledgerId, ledgerId)),
    ],
    [
      'the tax ledger mapping',
      db
        .select({ id: acTaxLedgerMap.ledgerId })
        .from(acTaxLedgerMap)
        .where(eq(acTaxLedgerMap.ledgerId, ledgerId)),
    ],
    [
      'a withholding section',
      db
        .select({ id: acWithholdingSection.id })
        .from(acWithholdingSection)
        .where(eq(acWithholdingSection.ledgerId, ledgerId)),
    ],
  ] as const;
  for (const [label, query] of uses)
    if ((await query.limit(1)).length) return label;
  return null;
}
