/** `INV/2026-27/` + 42 with padding 5 -> `INV/2026-27/00042`. Pure; the consumer decides prefix and period. */
export function formatNumber(
  prefix: string,
  value: bigint,
  padding: number,
): string {
  if (value < 1n) throw new Error('Document numbers start at 1');
  if (!Number.isInteger(padding) || padding < 0 || padding > 20) {
    throw new Error('padding must be an integer between 0 and 20');
  }
  return `${prefix}${value.toString().padStart(padding, '0')}`;
}

const SERIES_KEY = /^[a-z][a-z0-9._-]{0,63}$/;
const PERIOD_KEY = /^[A-Za-z0-9._-]{0,16}$/;

export function assertSeriesKeys(seriesKey: string, periodKey: string): void {
  if (!SERIES_KEY.test(seriesKey))
    throw new Error(`Invalid series key: "${seriesKey}"`);
  if (!PERIOD_KEY.test(periodKey))
    throw new Error(`Invalid period key: "${periodKey}"`);
}
