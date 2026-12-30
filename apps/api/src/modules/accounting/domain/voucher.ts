import { createHash } from 'node:crypto';
import { MAX_DB_MINOR } from '../../../core/money';

export type Side = 'debit' | 'credit';

/** Hashed in place of a bill number that is not given: the bill takes the voucher number. */
export const VOUCHER_NUMBER_BILL = '\u0001voucher-number';

export interface DraftLine {
  ledgerId: string;
  side: Side;
  /** Positive integer minor units; the side says whether it is a debit or a credit. */
  minor: bigint;
  narration?: string;
  /**
   * Makes this line a bill (a debit to a receivable ledger or a credit to a payable ledger of a party).
   * Without a `billNo` the bill is numbered with the voucher's own gapless number (sales invoices).
   */
  bill?: { billNo?: string; dueDate?: string; documentDate?: string };
  /** Split of this line over cost centres (ADR 0095); must add up to `minor` when given. */
  costCentres?: readonly { costCentreId: string; minor: bigint }[];
}

/** A broken voucher rule; the service maps it to 400. */
export class VoucherRuleError extends Error {}

export const MIN_LINES = 2;
export const MAX_LINES = 200;

/**
 * Pure checks every voucher must pass before it can be written: 2..200 lines, each amount a positive
 * integer within the database range, and debits equal credits exactly. Returns the voucher total.
 * (The database re-checks all of this at commit.)
 */
export function validateVoucher(lines: readonly DraftLine[]): {
  total: bigint;
} {
  if (lines.length < MIN_LINES)
    throw new VoucherRuleError(`A voucher needs at least ${MIN_LINES} lines`);
  if (lines.length > MAX_LINES)
    throw new VoucherRuleError(`A voucher can have at most ${MAX_LINES} lines`);
  let debit = 0n;
  let credit = 0n;
  lines.forEach((l, i) => {
    if (l.minor <= 0n)
      throw new VoucherRuleError(
        `Line ${i + 1}: amount must be greater than zero`,
      );
    if (l.minor > MAX_DB_MINOR)
      throw new VoucherRuleError(`Line ${i + 1}: amount is out of range`);
    if (l.side === 'debit') debit += l.minor;
    else credit += l.minor;
  });
  if (debit !== credit) {
    throw new VoucherRuleError(
      `Voucher is not balanced: debits ${debit} and credits ${credit} differ`,
    );
  }
  if (debit > MAX_DB_MINOR)
    throw new VoucherRuleError('Voucher total is out of range');
  return { total: debit };
}

/** A reversal posts the same lines on the opposite sides. */
export function reverseLines(lines: readonly DraftLine[]): DraftLine[] {
  return lines.map((l) => ({
    ...l,
    side: l.side === 'debit' ? 'credit' : 'debit',
  }));
}

/** One tax component of one document item, posted with the voucher (T-178). */
export interface TaxLineDraft {
  itemNo: number;
  taxCodeId: string;
  rateId: string;
  component: string;
  label: string;
  rateBp: number;
  supply: 'within' | 'between';
  direction: 'output' | 'input';
  recoverable: 'full' | 'partial' | 'none' | 'blocked';
  /** How the amount was rounded. Stored as a snapshot; not part of the request hash. */
  roundingMode?: string;
  baseMinor: bigint;
  amountMinor: bigint;
  /** The ledger the component's tax was posted to. */
  ledgerId: string;
}

export interface PostFingerprint {
  instrumentNo?: string;
  instrumentDate?: string;
  voucherTypeId: string;
  seriesId?: string;
  voucherDate: string;
  currency: string;
  narration: string;
  reversalOfId?: string;
  source?: { type: string; id: string };
  /** ADR 0091. Joins the hash only when present, so every existing request still replays. */
  branchId?: string;
  /** Joins the hash only when present. */
  reference?: string;
  /** Joins the hash only when present, like the branch. */
  taxLines?: readonly TaxLineDraft[];
  lines: readonly DraftLine[];
}

/**
 * Idempotency hash over an explicit, ordered tuple (never over a JSON string, whose key order a client
 * can vary). Same key + same fingerprint is a replay; same key + different fingerprint is a conflict.
 */
export function requestHash(f: PostFingerprint): string {
  const parts: string[] = [
    f.voucherTypeId,
    f.seriesId ?? '',
    f.voucherDate,
    f.currency,
    f.narration,
    f.reversalOfId ?? '',
    f.source ? `${f.source.type}:${f.source.id}` : '',
    String(f.lines.length),
  ];
  for (const l of f.lines) {
    parts.push(l.ledgerId, l.side, l.minor.toString(), l.narration ?? '');
    // Only a line with a bill adds parts, so a voucher without bills hashes exactly as it always did and old
    // requests still replay.
    if (l.bill) {
      parts.push(
        'bill',
        l.bill.billNo ?? VOUCHER_NUMBER_BILL,
        l.bill.dueDate ?? '',
      );
      // Joins the hash only when present, so earlier requests still replay.
      if (l.bill.documentDate) parts.push('dated', l.bill.documentDate);
    }
    // Only an allocated line adds parts, for the same reason. Sorted: the order of a split means nothing.
    for (const c of [...(l.costCentres ?? [])].sort((a, b) =>
      a.costCentreId.localeCompare(b.costCentreId),
    )) {
      parts.push('centre', c.costCentreId, c.minor.toString());
    }
  }
  if (f.branchId) parts.push('branch', f.branchId);
  if (f.instrumentNo || f.instrumentDate)
    parts.push('instrument', f.instrumentNo ?? '', f.instrumentDate ?? '');
  // Added only when given, so requests made before references existed still replay.
  if (f.reference) parts.push('reference', f.reference);
  for (const t of f.taxLines ?? []) {
    parts.push(
      'tax',
      String(t.itemNo),
      t.taxCodeId,
      t.rateId,
      t.component,
      String(t.rateBp),
      t.supply,
      t.direction,
      t.baseMinor.toString(),
      t.amountMinor.toString(),
    );
  }
  return createHash('sha256').update(parts.join('\u0000')).digest('hex');
}
