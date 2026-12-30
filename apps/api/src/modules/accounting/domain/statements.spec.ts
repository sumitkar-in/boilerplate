import {
  buildBalanceSheet,
  buildProfitLoss,
  buildSection,
  onTheirOwnSide,
  type StmtGroup,
  type StmtLedger,
} from './statements';

const g = (
  id: string,
  name: string,
  nature: StmtGroup['nature'],
  parentId: string | null = null,
): StmtGroup => ({ id, name, nature, parentId });
const l = (id: string, groupId: string, net: bigint): StmtLedger => ({
  id,
  code: id.toUpperCase(),
  name: `Ledger ${id}`,
  groupId,
  net,
});

const GROUPS: StmtGroup[] = [
  g('assets', 'Assets', 'asset'),
  g('cash', 'Cash', 'asset', 'assets'),
  g('debtors', 'Debtors', 'asset', 'assets'),
  g('liab', 'Liabilities', 'liability'),
  g('eq', 'Capital', 'equity'),
  g('inc', 'Income', 'income'),
  g('exp', 'Expenses', 'expense'),
  g('rent', 'Rent', 'expense', 'exp'),
];

describe('statement sections', () => {
  it('rolls ledgers up a group tree on the nature normal side', () => {
    const s = buildSection('asset', GROUPS, [
      l('c1', 'cash', 5000n),
      l('c2', 'cash', 2500n),
      l('d1', 'debtors', 1000n),
    ]);
    expect(s.total).toBe(8500n);
    expect(s.nodes).toHaveLength(1);
    const assets = s.nodes[0];
    expect(assets).toMatchObject({
      name: 'Assets',
      amount: 8500n,
      ledgers: [],
    });
    expect(assets.children.map((c) => [c.name, c.amount])).toEqual([
      ['Cash', 7500n],
      ['Debtors', 1000n],
    ]);
    expect(assets.children[0].ledgers.map((x) => x.amount)).toEqual([
      5000n,
      2500n,
    ]);
  });

  it('shows credit-normal natures positive and lets a contra ledger reduce its group', () => {
    const s = buildSection('liability', GROUPS, [
      l('p1', 'liab', -9000n),
      l('p2', 'liab', 1500n),
    ]);
    expect(s.total).toBe(7500n);
    expect(s.nodes[0].ledgers.map((x) => x.amount)).toEqual([9000n, -1500n]);
  });

  it('leaves out zero ledgers and groups with nothing in them', () => {
    const s = buildSection('asset', GROUPS, [
      l('c1', 'cash', 0n),
      l('d1', 'debtors', 10n),
    ]);
    expect(s.nodes[0].children.map((c) => c.name)).toEqual(['Debtors']);
    expect(buildSection('equity', GROUPS, [])).toEqual({
      nodes: [],
      total: 0n,
    });
  });

  it('treats a group whose parent is of another nature as a root', () => {
    const odd = [
      g('a', 'A', 'asset'),
      g('b', 'B', 'asset', 'inc'),
      g('inc', 'Inc', 'income'),
    ];
    expect(
      buildSection('asset', odd, [l('x', 'b', 5n)]).nodes.map((n) => n.name),
    ).toEqual(['B']);
  });
});

describe('profit and loss', () => {
  it('is income minus expense, and a loss is negative', () => {
    const profit = buildProfitLoss(GROUPS, [
      l('i', 'inc', -100000n),
      l('r', 'rent', 30000n),
      l('e', 'exp', 20000n),
    ]);
    expect(profit.income.total).toBe(100000n);
    expect(profit.expense.total).toBe(50000n);
    expect(profit.profit).toBe(50000n);
    expect(
      buildProfitLoss(GROUPS, [l('i', 'inc', -1000n), l('e', 'exp', 4000n)])
        .profit,
    ).toBe(-3000n);
  });
});

describe('balance sheet', () => {
  it('balances once the profit to date is counted in equity', () => {
    // capital 50000 in cash; sale 100000 on credit; rent 30000 paid from cash.
    const sheet = buildBalanceSheet(GROUPS, [
      l('cash1', 'cash', 50000n - 30000n),
      l('deb', 'debtors', 100000n),
      l('cap', 'eq', -50000n),
      l('sales', 'inc', -100000n),
      l('rent1', 'rent', 30000n),
    ]);
    expect(sheet.assets.total).toBe(120000n);
    expect(sheet.equity.total).toBe(50000n);
    expect(sheet.profitToDate).toBe(70000n);
    expect(sheet.equityTotal).toBe(120000n);
    expect(sheet.liabilitiesAndEquity).toBe(120000n);
    expect(sheet.balanced).toBe(true);
  });

  it('reports unbalanced books instead of hiding it', () => {
    expect(buildBalanceSheet(GROUPS, [l('cash1', 'cash', 100n)]).balanced).toBe(
      false,
    );
  });

  it('handles an empty book', () => {
    const s = buildBalanceSheet(GROUPS, []);
    expect(s).toMatchObject({
      profitToDate: 0n,
      equityTotal: 0n,
      balanced: true,
    });
  });
});

describe('advances and overdrafts', () => {
  it('stand on their own side, and the sheet still balances', () => {
    const books = [
      l('owes', 'debtors', 5000n),
      l('ahead', 'debtors', -2000n),
      l('od', 'cash', -1000n),
      l('cap', 'eq', -2000n),
    ];
    const plain = buildBalanceSheet(GROUPS, books);
    expect(plain.assets.total).toBe(2000n);
    const moved = onTheirOwnSide(
      GROUPS,
      books,
      new Map([
        ['owes', 'receivable'],
        ['ahead', 'receivable'],
        ['od', 'bank'],
      ]),
      { asset: 'assets', liability: 'liab' },
    );
    const sheet = buildBalanceSheet(moved.groups, moved.ledgers);
    expect(sheet.assets.total).toBe(5000n);
    expect(sheet.liabilities.total).toBe(3000n);
    expect(sheet.liabilities.nodes[0].children.map((n) => n.name)).toEqual([
      'Advances from customers',
      'Bank overdrafts',
    ]);
    expect(sheet.balanced).toBe(true);
  });
});
