import { BadRequestException } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { cashLedgers } from './cash-ledgers';
import { acVoucherLine } from './entities/voucher';

/** Refuses lines that would leave a cash or bank ledger below zero. Overdraft accounts may go there. */
export async function assertCashStaysPositive(
  tx: NodePgDatabase,
  lines: { ledgerId: string; side: 'debit' | 'credit'; minor: bigint }[],
) {
  const change = new Map<string, bigint>();
  for (const l of lines)
    change.set(
      l.ledgerId,
      (change.get(l.ledgerId) ?? 0n) +
        (l.side === 'debit' ? l.minor : -l.minor),
    );
  const falling = [...change].filter(([, by]) => by < 0n).map(([id]) => id);
  if (!falling.length) return;
  const guarded = (await cashLedgers(tx))
    .filter((l) => !l.overdraft && falling.includes(l.id))
    // Always locked in the same order, so two vouchers cannot wait on each other.
    .sort((a, b) => a.id.localeCompare(b.id));
  for (const ledger of guarded) {
    // Two payments at once must not each see the whole balance.
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(current_schema() || ':ac-cash:' || ${ledger.id}))`,
    );
    const [row] = await tx
      .select({
        balance: sql<string>`coalesce(sum(${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor}), 0)::text`,
      })
      .from(acVoucherLine)
      .where(eq(acVoucherLine.ledgerId, ledger.id));
    if (BigInt(row.balance) + change.get(ledger.id)! < 0n)
      throw new BadRequestException(
        `"${ledger.name}" does not hold enough for this`,
      );
  }
}
