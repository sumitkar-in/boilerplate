/** Vouchers this module posts for its own documents, which a person may reverse from the voucher list. */
const OWN_SOURCES = ['fx_settlement'];
const OWN_PREFIX = 'accounting.';

/**
 * Why a posted voucher cannot be reversed from the voucher list, or null. A voucher that belongs to another
 * record is undone there, or the record and the books would disagree.
 */
export function reversalRefusal(v: {
  isClosing: boolean;
  sourceType: string | null;
}): string | null {
  if (v.isClosing)
    return 'This voucher closes a year: reopen the year instead of reversing it';
  if (
    !v.sourceType ||
    v.sourceType.startsWith(OWN_PREFIX) ||
    OWN_SOURCES.includes(v.sourceType)
  )
    return null;
  const owner = v.sourceType.split(/[._]/)[0];
  return `This voucher was posted by ${owner}: undo it there, so that its records and the books stay equal`;
}

/** Today, unless the voucher itself is dated later: a reversal never comes before what it reverses. */
export const reversalDate = (originalDate: string, today: string): string =>
  originalDate > today ? originalDate : today;
