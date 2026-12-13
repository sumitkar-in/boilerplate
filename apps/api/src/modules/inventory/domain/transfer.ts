import { outValue, type Rounding } from './valuation';
import type { JournalLine } from './stock-journal';

/** One line of a transfer as it stands before a receipt. Quantities are scaled integers. */
export interface TransferLineState {
  qtySent: bigint;
  qtyReceived: bigint;
  qtyShort: bigint;
  valueSentMinor: bigint;
  valueReleasedMinor: bigint;
}

export class TransferRuleError extends Error {}

export interface ReceiptSplit {
  /** Value that leaves the in-transit warehouse for this receipt. */
  releasedMinor: bigint;
  /** The part of it that arrives at the destination. */
  receivedMinor: bigint;
  /** The part written off as a shortage. */
  shortMinor: bigint;
}

/**
 * What a receipt takes out of transit. The value still in transit for the line is its average; the receipt
 * takes `received + short` of it, so the last receipt takes exactly what is left. The released value is then
 * split between what arrived and what is short.
 */
export function receiptSplit(
  line: TransferLineState,
  received: bigint,
  short: bigint,
  rounding: Rounding,
): ReceiptSplit {
  if (received < 0n || short < 0n || received + short === 0n)
    throw new TransferRuleError('Give a received or short quantity');
  const remaining = line.qtySent - line.qtyReceived - line.qtyShort;
  if (received + short > remaining)
    throw new TransferRuleError(
      'More than is still in transit: received plus short cannot exceed what was sent',
    );
  const take = received + short;
  const released = outValue(
    {
      qty: remaining,
      value: line.valueSentMinor - line.valueReleasedMinor,
    },
    take,
    rounding,
  );
  const receivedMinor =
    short === 0n
      ? released
      : received === 0n
        ? 0n
        : outValue({ qty: take, value: released }, received, rounding);
  return {
    releasedMinor: released,
    receivedMinor,
    shortMinor: released - receivedMinor,
  };
}

/** The transfer status after a receipt: received once nothing is left in transit. */
export function transferStatus(
  lines: readonly Pick<
    TransferLineState,
    'qtySent' | 'qtyReceived' | 'qtyShort'
  >[],
): 'dispatched' | 'partially_received' | 'received' {
  const open = lines.some((l) => l.qtyReceived + l.qtyShort < l.qtySent);
  if (!open) return 'received';
  return lines.some((l) => l.qtyReceived + l.qtyShort > 0n)
    ? 'partially_received'
    : 'dispatched';
}

/** Dispatch: the source branch hands value to the in-transit ledger. */
export function dispatchJournal(valueMinor: bigint): JournalLine[] {
  if (valueMinor === 0n) return [];
  return [
    { role: 'stock_in_transit', side: 'debit', minor: valueMinor },
    { role: 'inventory', side: 'credit', minor: valueMinor },
  ];
}

/** Goods received: the destination branch takes what arrived; a shortage is a loss. */
export function receiptJournal(
  receivedMinor: bigint,
  shortMinor: bigint,
): JournalLine[] {
  const lines: JournalLine[] = [];
  if (receivedMinor > 0n)
    lines.push({ role: 'inventory', side: 'debit', minor: receivedMinor });
  if (shortMinor > 0n)
    lines.push({ role: 'stock_adjustment', side: 'debit', minor: shortMinor });
  const total = receivedMinor + shortMinor;
  if (total > 0n)
    lines.push({ role: 'stock_in_transit', side: 'credit', minor: total });
  return lines;
}
