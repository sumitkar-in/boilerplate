/** A broken lot rule; the services map it to 400. */
export class LotRuleError extends Error {}

export const ITEM_TRACKING_KINDS = ['none', 'batch', 'serial', 'imei'] as const;
export type ItemTracking = (typeof ITEM_TRACKING_KINDS)[number];

/** The digits of an IMEI (15, the last a Luhn check digit). */
const IMEI_DIGITS = 15;

/** Luhn check over a digit string: doubles every second digit from the right. */
export function luhnValid(digits: string): boolean {
  if (!/^\d+$/.test(digits)) return false;
  let sum = 0;
  let double = false;
  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let d = Number(digits[i]);
    if (double) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
    double = !double;
  }
  return sum % 10 === 0;
}

/** What a tracked item's lot number must look like: free text for a batch or serial, 15 digits with a check for an IMEI. */
export function assertLotNumber(tracking: ItemTracking, lotNo: string): string {
  // An IMEI is often written in groups; the digits are the number.
  const text = tracking === 'imei' ? lotNo.replace(/[\s-]/g, '') : lotNo.trim();
  if (!text) throw new LotRuleError('Give the lot, serial or IMEI number');
  if (tracking === 'imei') {
    if (text.length !== IMEI_DIGITS || !luhnValid(text))
      throw new LotRuleError(
        `${text}: an IMEI is ${IMEI_DIGITS} digits with a valid check digit`,
      );
  }
  return text;
}

/** The second IMEI, when one is given: only for IMEI items, a valid IMEI, and not the first again. */
export function assertSecondImei(
  tracking: ItemTracking,
  first: string,
  second: string | undefined,
): string | undefined {
  if (!second?.trim()) return undefined;
  if (tracking !== 'imei')
    throw new LotRuleError('Only an IMEI item has a second IMEI');
  const text = assertLotNumber(tracking, second);
  if (text === first)
    throw new LotRuleError('The two IMEIs cannot be the same');
  return text;
}

/** An item that can have an expiry date must be a batch item: a serial or IMEI unit is one thing, not a batch. */
export function assertTrackingRules(
  tracking: ItemTracking,
  hasExpiry: boolean,
) {
  if (hasExpiry && tracking !== 'batch')
    throw new LotRuleError('Expiry dates are kept for batch items only');
}

/** Dates of a lot: an expiry is needed when the item has one, and nothing is made after it expires. */
export function assertLotDates(
  hasExpiry: boolean,
  expiryDate: string | null | undefined,
  mfgDate: string | null | undefined,
) {
  if (hasExpiry && !expiryDate)
    throw new LotRuleError('This item needs an expiry date on every lot');
  if (!hasExpiry && expiryDate)
    throw new LotRuleError('This item does not keep an expiry date');
  if (mfgDate && expiryDate && mfgDate > expiryDate)
    throw new LotRuleError('A lot cannot expire before it is made');
}

/** Serial and IMEI units are one thing each: a move is exactly one unit in or out. */
export function assertSingleUnit(
  tracking: ItemTracking,
  qtyDelta: bigint,
  scale: number,
) {
  if (tracking !== 'serial' && tracking !== 'imei') return;
  const one = 10n ** BigInt(scale);
  if (qtyDelta !== one && qtyDelta !== -one)
    throw new LotRuleError('A serial or IMEI number is one unit at a time');
}

/** Whole days from `today` to `expiry` (negative once expired), both as YYYY-MM-DD. */
export function daysToExpiry(today: string, expiry: string): number {
  const ms =
    Date.parse(`${expiry}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`);
  return Math.round(ms / 86_400_000);
}

export type FieldKind = 'text' | 'number' | 'date';
export type LotFieldDef = { code: string; kind: FieldKind; isActive: boolean };

/**
 * The extra fields of a lot, checked against the tenant's definitions: keys that are not defined are dropped,
 * values must fit their kind, and an empty value removes the field.
 */
export function sanitizeLotAttributes(
  defs: readonly LotFieldDef[],
  input: Record<string, unknown> | undefined,
): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  if (!input) return out;
  const byCode = new Map(
    defs.filter((d) => d.isActive).map((d) => [d.code, d]),
  );
  for (const [key, raw] of Object.entries(input)) {
    const def = byCode.get(key);
    if (!def || raw === null || raw === undefined || raw === '') continue;
    if (def.kind === 'number') {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isFinite(n))
        throw new LotRuleError(`${key} must be a number`);
      out[key] = n;
    } else if (def.kind === 'date') {
      if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw))
        throw new LotRuleError(`${key} must be a date (YYYY-MM-DD)`);
      out[key] = raw;
    } else {
      if (typeof raw !== 'string')
        throw new LotRuleError(`${key} must be text`);
      out[key] = raw.slice(0, 500);
    }
  }
  return out;
}
