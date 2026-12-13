import type { AccountNature } from '@boilerplate/contracts';

export interface StmtGroup {
  id: string;
  name: string;
  nature: AccountNature;
  parentId: string | null;
}

/** A ledger's net movement (debit minus credit) over the statement's dates. */
export interface StmtLedger {
  id: string;
  code: string;
  name: string;
  groupId: string;
  net: bigint;
}

export interface StmtLedgerLine {
  id: string;
  code: string;
  name: string;
  amount: bigint;
}

export interface StmtNode {
  id: string;
  name: string;
  amount: bigint;
  ledgers: StmtLedgerLine[];
  children: StmtNode[];
}

export interface StmtSection {
  nodes: StmtNode[];
  total: bigint;
}

const CREDIT_NORMAL: readonly AccountNature[] = [
  'liability',
  'equity',
  'income',
];

/** Amount on the nature's normal side: a debit-normal ledger shows its net, a credit-normal one the opposite. */
const natural = (nature: AccountNature, net: bigint): bigint =>
  CREDIT_NORMAL.includes(nature) ? -net : net;

/**
 * One nature's groups as a tree with every group rolled up. A contra ledger (balance on the abnormal side)
 * simply comes out negative, so it reduces its group. Empty groups and zero ledgers are left out.
 */
export function buildSection(
  nature: AccountNature,
  groups: readonly StmtGroup[],
  ledgers: readonly StmtLedger[],
): StmtSection {
  const mine = groups.filter((g) => g.nature === nature);
  const ids = new Set(mine.map((g) => g.id));
  const build = (g: StmtGroup): StmtNode | null => {
    const lines = ledgers
      .filter((l) => l.groupId === g.id && l.net !== 0n)
      .map((l) => ({
        id: l.id,
        code: l.code,
        name: l.name,
        amount: natural(nature, l.net),
      }));
    const children = mine
      .filter((c) => c.parentId === g.id)
      .map(build)
      .filter((n): n is StmtNode => n !== null);
    if (lines.length === 0 && children.length === 0) return null;
    const amount =
      lines.reduce((s, l) => s + l.amount, 0n) +
      children.reduce((s, c) => s + c.amount, 0n);
    return { id: g.id, name: g.name, amount, ledgers: lines, children };
  };
  const nodes = mine
    .filter((g) => g.parentId === null || !ids.has(g.parentId))
    .map(build)
    .filter((n): n is StmtNode => n !== null);
  return { nodes, total: nodes.reduce((s, n) => s + n.amount, 0n) };
}

export interface ProfitLoss {
  income: StmtSection;
  expense: StmtSection;
  /** Income minus expense; negative is a loss. */
  profit: bigint;
}

export function buildProfitLoss(
  groups: readonly StmtGroup[],
  ledgers: readonly StmtLedger[],
): ProfitLoss {
  const income = buildSection('income', groups, ledgers);
  const expense = buildSection('expense', groups, ledgers);
  return { income, expense, profit: income.total - expense.total };
}

export interface BalanceSheet {
  assets: StmtSection;
  liabilities: StmtSection;
  equity: StmtSection;
  /** All income minus all expense up to the date: there is no year-end close, so it sits in equity. */
  profitToDate: bigint;
  equityTotal: bigint;
  liabilitiesAndEquity: bigint;
  /** Assets equal liabilities plus equity. False means the books are broken; the report says so. */
  balanced: boolean;
}

/** `ledgers` carry the net movement from the start of the books through the statement date, for every nature. */
export function buildBalanceSheet(
  groups: readonly StmtGroup[],
  ledgers: readonly StmtLedger[],
): BalanceSheet {
  const assets = buildSection('asset', groups, ledgers);
  const liabilities = buildSection('liability', groups, ledgers);
  const equity = buildSection('equity', groups, ledgers);
  const { profit } = buildProfitLoss(groups, ledgers);
  const equityTotal = equity.total + profit;
  const liabilitiesAndEquity = liabilities.total + equityTotal;
  return {
    assets,
    liabilities,
    equity,
    profitToDate: profit,
    equityTotal,
    liabilitiesAndEquity,
    balanced: assets.total === liabilitiesAndEquity,
  };
}
