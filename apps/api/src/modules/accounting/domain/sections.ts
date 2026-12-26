import type { AccountNature, StatementSection } from '@boilerplate/contracts';

export interface SectionGroup {
  id: string;
  name: string;
  nature: AccountNature;
  parentId: string | null;
  statementSection: StatementSection | null;
}

/** A ledger's movement, debit minus credit, one amount per column. */
export interface SectionLedger {
  id: string;
  code: string;
  name: string;
  groupId: string;
  nets: bigint[];
}

export interface SectionLine {
  id: string;
  code: string;
  name: string;
  groupName: string;
  amounts: bigint[];
}

export interface Section {
  lines: SectionLine[];
  totals: bigint[];
}

/** A group's own section, else its nearest parent's, else the one for its nature. */
export function sectionOf(
  groupId: string,
  groups: ReadonlyMap<string, SectionGroup>,
  fallback: Record<'income' | 'expense', StatementSection>,
): StatementSection {
  const seen = new Set<string>();
  let cursor = groups.get(groupId);
  const nature = cursor?.nature;
  while (cursor && !seen.has(cursor.id)) {
    if (cursor.statementSection) return cursor.statementSection;
    seen.add(cursor.id);
    cursor = cursor.parentId ? groups.get(cursor.parentId) : undefined;
  }
  return fallback[nature === 'income' ? 'income' : 'expense'];
}

/** Groups top to bottom as the chart shows them; `groups` must already be in sibling order. */
function chartOrder(groups: readonly SectionGroup[]): Map<string, number> {
  const ids = new Set(groups.map((g) => g.id));
  const order = new Map<string, number>();
  const walk = (g: SectionGroup) => {
    if (order.has(g.id)) return;
    order.set(g.id, order.size);
    groups.filter((c) => c.parentId === g.id).forEach(walk);
  };
  groups.filter((g) => !g.parentId || !ids.has(g.parentId)).forEach(walk);
  return order;
}

const add = (a: bigint[], b: bigint[]) => a.map((v, i) => v + b[i]);

/** Revenue to net profit, column by column. Income shows credit positive, expense debit positive. */
export function buildSectionedProfitLoss(
  groups: readonly SectionGroup[],
  ledgers: readonly SectionLedger[],
  columns: number,
  fallback: Record<'income' | 'expense', StatementSection>,
) {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const order = chartOrder(groups);
  const zero = () => Array<bigint>(columns).fill(0n);
  const section = (): Section => ({ lines: [], totals: zero() });
  const sections = {
    revenue: section(),
    cost_of_sales: section(),
    operating_expense: section(),
    other_income: section(),
    finance_cost: section(),
    tax: section(),
  } satisfies Record<StatementSection, Section>;
  const sorted = [...ledgers].sort(
    (a, b) =>
      order.get(a.groupId)! - order.get(b.groupId)! ||
      a.code.localeCompare(b.code),
  );
  for (const l of sorted) {
    const group = byId.get(l.groupId);
    if (!group || (group.nature !== 'income' && group.nature !== 'expense'))
      continue;
    if (l.nets.every((v) => v === 0n)) continue;
    const amounts = group.nature === 'income' ? l.nets.map((v) => -v) : l.nets;
    const target = sections[sectionOf(group.id, byId, fallback)];
    target.lines.push({
      id: l.id,
      code: l.code,
      name: l.name,
      groupName: group.name,
      amounts,
    });
    target.totals = add(target.totals, amounts);
  }
  const less = (a: bigint[], b: bigint[]) => a.map((v, i) => v - b[i]);
  const grossProfit = less(
    sections.revenue.totals,
    sections.cost_of_sales.totals,
  );
  const operatingProfit = less(grossProfit, sections.operating_expense.totals);
  const beforeTax = less(
    add(operatingProfit, sections.other_income.totals),
    sections.finance_cost.totals,
  );
  return {
    sections,
    grossProfit,
    operatingProfit,
    profitBeforeTax: beforeTax,
    netProfit: less(beforeTax, sections.tax.totals),
  };
}
