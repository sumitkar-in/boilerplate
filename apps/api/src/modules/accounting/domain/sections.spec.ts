import { buildSectionedProfitLoss, type SectionGroup } from './sections';

const group = (
  id: string,
  nature: 'income' | 'expense',
  extra: Partial<SectionGroup> = {},
): SectionGroup => ({
  id,
  name: id,
  nature,
  parentId: null,
  statementSection: null,
  ...extra,
});
const ledger = (id: string, groupId: string, ...nets: bigint[]) => ({
  id,
  code: id,
  name: id,
  groupId,
  nets,
});
const fallback = { income: 'revenue', expense: 'operating_expense' } as const;

describe('sectioned profit and loss', () => {
  const groups = [
    group('sales', 'income'),
    group('interest', 'income', { statementSection: 'other_income' }),
    group('cogs', 'expense', { statementSection: 'cost_of_sales' }),
    group('freight', 'expense', { parentId: 'cogs' }),
    group('office', 'expense'),
    group('taxes', 'expense', { statementSection: 'tax' }),
  ];
  const report = buildSectionedProfitLoss(
    groups,
    [
      ledger('S', 'sales', -1000n, -2000n),
      ledger('I', 'interest', -50n, 0n),
      ledger('F', 'freight', 400n, 100n),
      ledger('O', 'office', 100n, 100n),
      ledger('T', 'taxes', 30n, 0n),
    ],
    2,
    fallback,
  );

  it('places a child with its parent and an unplaced group by its nature', () => {
    expect(report.sections.cost_of_sales.lines.map((l) => l.id)).toEqual(['F']);
    expect(report.sections.operating_expense.lines.map((l) => l.id)).toEqual([
      'O',
    ]);
  });

  it('steps down to net profit in every column', () => {
    expect(report.grossProfit).toEqual([600n, 1900n]);
    expect(report.operatingProfit).toEqual([500n, 1800n]);
    expect(report.profitBeforeTax).toEqual([550n, 1800n]);
    expect(report.netProfit).toEqual([520n, 1800n]);
  });

  it('follows the group order and keeps the totals', () => {
    const turned = buildSectionedProfitLoss(
      [...groups].reverse(),
      [ledger('S', 'sales', -10n), ledger('D', 'interest', -5n)],
      1,
      { income: 'revenue', expense: 'tax' },
    );
    expect(turned.netProfit).toEqual([15n]);
  });
});
