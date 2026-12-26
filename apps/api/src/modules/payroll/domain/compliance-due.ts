import type { ComplianceDuesRule } from '../rules/presets';
import { addMonths } from './months';

export type Due = ComplianceDuesRule['dues'][number];

/** Which run lines make each deposit owed. */
export const DUE_LINES: Record<Due['code'], RegExp> = {
  pf: /^(pf|eps|edli)_/,
  esi: /^esi_/,
  tds: /^tds$/,
};

export function dueDate(month: string, due: Due): string {
  const next = addMonths(month, 1);
  return due.marchDue && month.endsWith('-03')
    ? `${month.slice(0, 4)}-${due.marchDue}`
    : `${next}-${String(due.day).padStart(2, '0')}`;
}
