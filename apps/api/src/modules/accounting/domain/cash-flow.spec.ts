import {
  assertClassAllowed,
  buildCashFlow,
  classOf,
  type FlowGroup,
  buildDirectCashFlow,
} from './cash-flow';

const group = (
  id: string,
  nature: FlowGroup['nature'],
  cashFlowClass: FlowGroup['cashFlowClass'] = null,
  parentId: string | null = null,
): FlowGroup => ({ id, name: id, nature, cashFlowClass, parentId });
const ledger = (
  id: string,
  groupId: string,
  movement: bigint,
  opening = 0n,
) => ({
  id,
  code: id,
  name: id,
  groupId,
  opening,
  movement,
});

const groups = [
  group('bank', 'asset', 'cash'),
  group('debtors', 'asset'),
  group('fixed', 'asset', 'investing'),
  group('machines', 'asset', null, 'fixed'),
  group('capital', 'equity'),
  group('sales', 'income'),
  group('rent', 'expense'),
];

describe('cash flow', () => {
  it('explains the change in cash from profit and balance sheet movements', () => {
    // Capital 1000 in; sold 500 of which 200 unpaid; rent 50; machine 300.
    const flow = buildCashFlow(groups, [
      ledger('b', 'bank', 950n, 100n),
      ledger('d', 'debtors', 200n),
      ledger('m', 'machines', 300n),
      ledger('c', 'capital', -1000n),
      ledger('s', 'sales', -500n),
      ledger('r', 'rent', 50n),
    ]);
    expect(flow.profit).toBe(450n);
    expect(flow.operating.total).toBe(250n);
    expect(flow.investing.total).toBe(-300n);
    expect(flow.financing.total).toBe(1000n);
    expect(flow.openingCash).toBe(100n);
    expect(flow.closingCash).toBe(1050n);
    expect(flow.balanced).toBe(true);
  });

  it('inherits a class from the parent group, else defaults by nature', () => {
    const byId = new Map(groups.map((g) => [g.id, g]));
    expect(classOf('machines', byId)).toBe('investing');
    expect(classOf('debtors', byId)).toBe('operating');
    expect(classOf('capital', byId)).toBe('financing');
  });

  it('allows only an asset to be cash and no class on income or expense', () => {
    expect(() => assertClassAllowed('asset', 'cash')).not.toThrow();
    expect(() => assertClassAllowed('liability', 'cash')).toThrow(/asset/);
    expect(() => assertClassAllowed('income', 'operating')).toThrow(/profit/);
  });
});

describe('direct cash flow', () => {
  const groups = [
    {
      id: 'sales',
      name: 'Sales',
      nature: 'income' as const,
      parentId: null,
      cashFlowClass: null,
    },
    {
      id: 'plant',
      name: 'Plant',
      nature: 'asset' as const,
      parentId: null,
      cashFlowClass: 'investing' as const,
    },
  ];

  it('nets receipts against payments by group and class', () => {
    const flow = buildDirectCashFlow(groups, [
      { groupId: 'sales', receipts: 100n, payments: 10n },
      { groupId: 'plant', receipts: 0n, payments: 40n },
    ]);
    expect(flow.lines.map((l) => [l.name, l.section])).toEqual([
      ['Sales', 'operating'],
      ['Plant', 'investing'],
    ]);
    expect(flow.net).toBe(50n);
  });
});
