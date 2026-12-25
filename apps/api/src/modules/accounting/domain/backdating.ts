/** Why a voucher entered by hand is too old, or null. `days` null means no limit. Dates are YYYY-MM-DD. */
export function backdateRefusal(
  voucherDate: string,
  today: string,
  days: number | null | undefined,
): string | null {
  if (days === null || days === undefined) return null;
  const earliest = new Date(`${today}T00:00:00Z`);
  earliest.setUTCDate(earliest.getUTCDate() - days);
  const limit = earliest.toISOString().slice(0, 10);
  return voucherDate < limit
    ? `A voucher cannot be dated before ${limit}: entries may be at most ${days} days old`
    : null;
}
