import { BadRequestException } from '@nestjs/common';
import { eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { cashLedgers } from './cash-ledgers';
import { acVoucher, acVoucherLine } from './entities/voucher';

/**
 * Refuses lines that would leave a cash or bank ledger below zero on their day or any later one: money that came
 * in afterwards could not have paid for them. Overdraft accounts may go there.
 */
export async function assertCashStaysPositive(
  tx: NodePgDatabase,
  lines: { ledgerId: string; side: 'debit' | 'credit'; minor: bigint }[],
  date: string,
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
    // One row for everything up to `date`, then one for each later day with an entry.
    const entries = tx
      .select({
        day: sql<string>`greatest(${acVoucher.voucherDate}, ${date}::date)`.as(
          'day',
        ),
        net: sql<string>`${acVoucherLine.debitMinor} - ${acVoucherLine.creditMinor}`.as(
          'net',
        ),
      })
      .from(acVoucherLine)
      .innerJoin(acVoucher, eq(acVoucher.id, acVoucherLine.voucherId))
      .where(eq(acVoucherLine.ledgerId, ledger.id))
      .as('entries');
    const days = tx
      .select({
        day: entries.day,
        balance:
          sql<string>`sum(sum(${entries.net})) OVER (ORDER BY ${entries.day})`.as(
            'balance',
          ),
      })
      .from(entries)
      .groupBy(entries.day)
      .as('days');
    const [row] = await tx
      .select({
        // With nothing up to `date` the ledger is at nil on it, whatever comes in later.
        balance: sql<string>`(CASE WHEN bool_or(${days.day} = ${date}::date) THEN min(${days.balance})
          ELSE least(min(${days.balance}), 0) END)::text`,
      })
      .from(days);
    if (BigInt(row.balance ?? 0) + change.get(ledger.id)! < 0n)
      throw new BadRequestException(
        `"${ledger.name}" does not hold enough for this on ${date} or later`,
      );
  }
}
