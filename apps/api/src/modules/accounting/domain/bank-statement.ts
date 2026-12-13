import { decimalToMinor } from '@boilerplate/contracts';
import { MAX_DB_MINOR } from '../../../core/money';
import { assertRealDate } from './period-lock';

export class StatementRuleError extends Error {}

export const STATEMENT_COLUMNS = [
  'date',
  'description',
  'reference',
  'withdrawal',
  'deposit',
] as const;
const DESCRIPTION_MAX = 500;
const REFERENCE_MAX = 100;

export interface StatementRow {
  date: string;
  description: string;
  reference: string;
  /** Positive is money in. */
  amount: bigint;
}

/** Thousands separators are dropped; anything else that is not a plain decimal is refused, never guessed. */
function amountOf(text: string, currency: string, line: number): bigint {
  const plain = text.replace(/,/g, '').trim();
  if (plain === '') return 0n;
  const minor = plain.startsWith('-') ? null : decimalToMinor(plain, currency);
  if (minor === null || BigInt(minor) > MAX_DB_MINOR)
    throw new StatementRuleError(`Line ${line}: "${text}" is not an amount`);
  return BigInt(minor);
}

/** Turns the parsed CSV (header first) into statement lines. One bad row fails the whole file. */
export function parseStatement(
  table: readonly (readonly string[])[],
  currency: string,
  maxRows: number,
): StatementRow[] {
  const [header, ...body] = table;
  const names = (header ?? []).map((h) => h.trim().toLowerCase());
  const at = (column: string) => names.indexOf(column);
  for (const column of ['date', 'withdrawal', 'deposit']) {
    if (at(column) < 0)
      throw new StatementRuleError(`The CSV needs a "${column}" column`);
  }
  if (!body.length) throw new StatementRuleError('The statement has no lines');
  if (body.length > maxRows)
    throw new StatementRuleError(`The CSV has more than ${maxRows} rows`);
  return body.map((cells, i) => {
    const line = i + 2;
    const cell = (column: string) => (cells[at(column)] ?? '').trim();
    const date = cell('date');
    try {
      assertRealDate(date);
    } catch {
      throw new StatementRuleError(`Line ${line}: date must be YYYY-MM-DD`);
    }
    const out = amountOf(cell('withdrawal'), currency, line);
    const into = amountOf(cell('deposit'), currency, line);
    if (out > 0n === into > 0n)
      throw new StatementRuleError(
        `Line ${line}: give either a withdrawal or a deposit`,
      );
    return {
      date,
      description: cell('description').slice(0, DESCRIPTION_MAX),
      reference: cell('reference').slice(0, REFERENCE_MAX),
      amount: into - out,
    };
  });
}

/**
 * The statement must add up, start after the previous one ends and continue from its closing balance, so a file
 * imported twice or a missing period is refused.
 */
export function checkStatement(
  rows: readonly StatementRow[],
  opening: bigint,
  closing: bigint,
  previous: { toDate: string; closing: bigint } | null,
): { fromDate: string; toDate: string } {
  const sum = rows.reduce((total, r) => total + r.amount, opening);
  if (sum !== closing)
    throw new StatementRuleError(
      'The opening balance and the lines do not add up to the closing balance',
    );
  const dates = rows.map((r) => r.date).sort();
  const fromDate = dates[0];
  const toDate = dates[dates.length - 1];
  if (previous && fromDate <= previous.toDate)
    throw new StatementRuleError(
      `This account already has a statement up to ${previous.toDate}`,
    );
  if (previous && opening !== previous.closing)
    throw new StatementRuleError(
      'The opening balance differs from the closing balance of the previous statement',
    );
  return { fromDate, toDate };
}
