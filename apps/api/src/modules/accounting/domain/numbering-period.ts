import type { SeriesResetPolicy as ResetPolicy } from '@boilerplate/contracts';

export class NumberingRuleError extends Error {}

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parts(date: string): { year: number; month: number } {
  const m = DATE.exec(date);
  if (!m)
    throw new NumberingRuleError(
      `Voucher date must be YYYY-MM-DD, got "${date}"`,
    );
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new NumberingRuleError(`"${date}" is not a real date`);
  }
  return { year, month };
}

/** The first calendar year of the fiscal year containing `date`. */
export function fiscalYearStart(date: string, startMonth: number): number {
  const { year, month } = parts(date);
  return month >= startMonth ? year : year - 1;
}

/**
 * Period key that scopes a gapless counter. Dates are plain `YYYY-MM-DD` strings (no time zones).
 * never -> '', calendar-year -> '2026', monthly -> '2026-12', fiscal-year -> '2026-27' (or '2026' when the
 * fiscal year starts in January).
 */
export function periodKey(
  date: string,
  policy: ResetPolicy,
  fiscalStartMonth: number,
): string {
  const { year, month } = parts(date);
  switch (policy) {
    case 'never':
      return '';
    case 'calendar-year':
      return String(year);
    case 'monthly':
      return `${year}-${String(month).padStart(2, '0')}`;
    case 'fiscal-year': {
      if (
        !Number.isInteger(fiscalStartMonth) ||
        fiscalStartMonth < 1 ||
        fiscalStartMonth > 12
      ) {
        throw new NumberingRuleError('Fiscal year start month must be 1 to 12');
      }
      if (fiscalStartMonth === 1) return String(year);
      const start = fiscalYearStart(date, fiscalStartMonth);
      return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
    }
  }
}

const TEMPLATE_CHARS = /^[A-Za-z0-9/._-]*(\{PERIOD\}[A-Za-z0-9/._-]*)*$/;
const MAX_PREFIX = 32;

/** Substitutes `{PERIOD}` with the period key; `INV/{PERIOD}/` + `2026-27` -> `INV/2026-27/`. */
export function renderPrefix(template: string, period: string): string {
  const rendered = template.split('{PERIOD}').join(period);
  if (rendered.length > MAX_PREFIX) {
    throw new NumberingRuleError(
      `Rendered prefix "${rendered}" exceeds ${MAX_PREFIX} characters`,
    );
  }
  return rendered;
}

/** Validates a template at write time: allowed characters, only the {PERIOD} token, and a worst-case rendered length. */
export function assertPrefixTemplate(
  template: string,
  policy: ResetPolicy,
): void {
  if (!TEMPLATE_CHARS.test(template)) {
    throw new NumberingRuleError(
      'Prefix may contain letters, digits, / . _ - and the {PERIOD} token only',
    );
  }
  if (policy !== 'never' && !template.includes('{PERIOD}')) {
    throw new NumberingRuleError(
      'A series that resets needs {PERIOD} in its prefix, or numbers repeat across periods',
    );
  }
  renderPrefix(template, policy === 'never' ? '' : '2026-27');
}
