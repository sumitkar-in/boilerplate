import type { PostingService } from '../accounting';
import { shareOf } from './domain/returns';

export type TaxRow = NonNullable<
  Parameters<PostingService['postWithin']>[1]['taxLines']
>[number];

/** A tax line as `TaxService.linesOf` reports it (amounts as strings). */
export type StoredTaxRow = Omit<
  TaxRow,
  'baseMinor' | 'amountMinor' | 'supply' | 'direction' | 'recoverable'
> & {
  baseMinor: string;
  amountMinor: string;
  supply: string;
  direction: string;
  recoverable: string;
  roundingMode?: string | null;
};

export interface Share {
  net: bigint;
  tax: bigint;
  taxRows: Array<Omit<TaxRow, 'itemNo'>>;
}

/**
 * The share of one original line that goes back. Its taxable value and tax are the ones the original
 * voucher recorded, so the rate in force then applies, not today's.
 */
export function lineShare(
  line: { lineNo: number; amountMinor: bigint },
  stored: StoredTaxRow[],
  before: bigint,
  now: bigint,
  of: bigint,
): Share {
  const rows = stored.filter((r) => r.itemNo === line.lineNo);
  const net = rows.length ? BigInt(rows[0].baseMinor) : line.amountMinor;
  const netBack = shareOf(net, before, now, of);
  const taxRows = rows.map((r) => ({
    taxCodeId: r.taxCodeId,
    rateId: r.rateId,
    component: r.component,
    label: r.label,
    rateBp: r.rateBp,
    supply: r.supply as TaxRow['supply'],
    direction: r.direction as TaxRow['direction'],
    recoverable: r.recoverable as TaxRow['recoverable'],
    roundingMode: r.roundingMode ?? undefined,
    ledgerId: r.ledgerId,
    baseMinor: netBack,
    amountMinor: shareOf(BigInt(r.amountMinor), before, now, of),
  }));
  return {
    net: netBack,
    tax: taxRows.reduce((s, r) => s + r.amountMinor, 0n),
    taxRows,
  };
}

/** One voucher line per tax ledger across the returned lines. */
export function byLedger(shares: Share[]) {
  const out = new Map<string, bigint>();
  for (const r of shares.flatMap((s) => s.taxRows))
    out.set(r.ledgerId, (out.get(r.ledgerId) ?? 0n) + r.amountMinor);
  return [...out].map(([ledgerId, minor]) => ({ ledgerId, minor }));
}

export const totalsOf = (shares: Share[]) => {
  const subtotal = shares.reduce((s, x) => s + x.net, 0n);
  const tax = shares.reduce((s, x) => s + x.tax, 0n);
  return { subtotal, tax, total: subtotal + tax };
};
