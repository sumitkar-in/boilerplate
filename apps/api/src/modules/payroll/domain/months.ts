/** `2026-12` plus 2 is `2027-02`. */
export function addMonths(month: string, count: number): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + count, 1)).toISOString().slice(0, 7);
}
