import type { AccountNature, CashFlowClass } from '@boilerplate/contracts';

export class CashFlowRuleError extends Error {}

export interface FlowGroup {
  id: string;
  name: string;
  nature: AccountNature;
  parentId: string | null;
  cashFlowClass: CashFlowClass | null;
}

/** A ledger's balance before the period and its movement in it, both debit minus credit. */
export interface FlowLedger {
  id: string;
  code: string;
  name: string;
  groupId: string;
  opening: bigint;
  movement: bigint;
}

export interface FlowLine {
  id: string;
  code: string;
  name: string;
  groupName: string;
  /** Effect on cash: positive is money in. */
  amount: bigint;
}

export interface FlowSection {
  lines: FlowLine[];
  total: bigint;
}

export interface CashFlow {
  profit: bigint;
  operating: FlowSection;
  investing: FlowSection;
  financing: FlowSection;
  openingCash: bigint;
  netChange: bigint;
  closingCash: bigint;
  /** False when no group is classed as cash, so the statement has no cash to explain. */
  cashConfigured: boolean;
  /** Opening cash plus the three sections equals closing cash. False means the books are broken. */
  balanced: boolean;
}

/** Only balance sheet groups have a class, and only an asset can be cash. */
export function assertClassAllowed(
  nature: AccountNature,
  cls: CashFlowClass,
): void {
  if (nature === 'income' || nature === 'expense') {
    throw new CashFlowRuleError(
      'Income and expense are part of profit and take no cash flow class',
    );
  }
  if (cls === 'cash' && nature !== 'asset') {
    throw new CashFlowRuleError('Only an asset group can be cash');
  }
}

/** A group's own class, else its nearest parent's, else financing for equity and operating for the rest. */
export function classOf(
  groupId: string,
  groups: ReadonlyMap<string, FlowGroup>,
): CashFlowClass {
  const seen = new Set<string>();
  let cursor = groups.get(groupId);
  const nature = cursor?.nature;
  while (cursor && !seen.has(cursor.id)) {
    if (cursor.cashFlowClass) return cursor.cashFlowClass;
    seen.add(cursor.id);
    cursor = cursor.parentId ? groups.get(cursor.parentId) : undefined;
  }
  return nature === 'equity' ? 'financing' : 'operating';
}

/** The indirect method: profit, then what each balance sheet movement did to cash. */
export function buildCashFlow(
  groups: readonly FlowGroup[],
  ledgers: readonly FlowLedger[],
): CashFlow {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const sections = {
    operating: { lines: [] as FlowLine[], total: 0n },
    investing: { lines: [] as FlowLine[], total: 0n },
    financing: { lines: [] as FlowLine[], total: 0n },
  };
  let profit = 0n;
  let openingCash = 0n;
  let closingCash = 0n;
  for (const l of ledgers) {
    const group = byId.get(l.groupId)!;
    if (group.nature === 'income' || group.nature === 'expense') {
      profit -= l.movement;
      continue;
    }
    const cls = classOf(group.id, byId);
    if (cls === 'cash') {
      openingCash += l.opening;
      closingCash += l.opening + l.movement;
      continue;
    }
    if (l.movement === 0n) continue;
    sections[cls].lines.push({
      id: l.id,
      code: l.code,
      name: l.name,
      groupName: group.name,
      amount: -l.movement,
    });
    sections[cls].total -= l.movement;
  }
  sections.operating.total += profit;
  const netChange =
    sections.operating.total +
    sections.investing.total +
    sections.financing.total;
  return {
    profit,
    ...sections,
    openingCash,
    netChange,
    closingCash,
    cashConfigured: groups.some((g) => g.cashFlowClass === 'cash'),
    balanced: openingCash + netChange === closingCash,
  };
}

/** Money in and out through one group's ledgers, from vouchers that touched cash. */
export interface CashMovement {
  groupId: string;
  receipts: bigint;
  payments: bigint;
}

/**
 * The direct method: a voucher balances, so what its other lines received and paid is exactly what cash changed.
 * Income and expense count as operating; a balance sheet group counts under its own class.
 */
export function buildDirectCashFlow(
  groups: readonly FlowGroup[],
  movements: readonly CashMovement[],
) {
  const byId = new Map(groups.map((g) => [g.id, g]));
  const lines = movements.map((m) => {
    const group = byId.get(m.groupId)!;
    const cls =
      group.nature === 'income' || group.nature === 'expense'
        ? 'operating'
        : classOf(group.id, byId);
    return {
      ...m,
      name: group.name,
      section: cls === 'cash' ? 'operating' : cls,
    };
  });
  const net = lines.reduce((s, l) => s + l.receipts - l.payments, 0n);
  return { lines, net };
}
