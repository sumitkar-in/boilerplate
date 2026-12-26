import { addMonths } from './months';

/** The last day for paying the bonus of the accounting year that starts in `first` (YYYY-MM). */
export function bonusDueOn(first: string, monthsAfterYearEnd: number): string {
  const month = addMonths(first, 11 + monthsAfterYearEnd);
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}
