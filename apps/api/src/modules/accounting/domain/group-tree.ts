import type { AccountNature } from '@boilerplate/contracts';

export class ChartRuleError extends Error {}

/** True when making `parentId` the parent of `groupId` would put a group beneath itself. */
export function wouldCreateCycle(
  groupId: string,
  parentId: string | null,
  parentOf: ReadonlyMap<string, string | null>,
): boolean {
  const seen = new Set<string>();
  let cursor: string | null = parentId;
  while (cursor !== null) {
    if (cursor === groupId) return true;
    if (seen.has(cursor)) return true; // pre-existing loop: refuse rather than spin
    seen.add(cursor);
    cursor = parentOf.get(cursor) ?? null;
  }
  return false;
}

/** A group's nature must equal its parent's, and a ledger's must equal its group's. */
export function assertNatureMatches(
  child: AccountNature,
  parent: AccountNature,
  what: 'group' | 'ledger',
): void {
  if (child !== parent) {
    throw new ChartRuleError(
      `A ${what} of nature "${child}" cannot sit under a "${parent}" ${what === 'group' ? 'parent group' : 'group'}`,
    );
  }
}

export type TreeGroup = {
  id: string;
  name: string;
  nature: AccountNature;
  parentId: string | null;
  sortOrder?: number;
  schedule?: string | null;
  statementSection?: string | null;
};
export type TreeLedger = {
  id: string;
  name: string;
  code: string;
  nature: AccountNature;
  groupId: string;
  isContra: boolean;
  isSystem: boolean;
  isActive?: boolean;
  description?: string | null;
  gstApplicable?: boolean;
  tdsApplicable?: boolean;
  requiresCostCentre?: boolean;
  requiresBranch?: boolean;
};
export type ChartNode = TreeGroup & {
  children: ChartNode[];
  ledgers: TreeLedger[];
};

/** The chosen order first; groups nobody has ordered follow by name. */
export const byGroupOrder = (
  a: { name: string; sortOrder?: number },
  b: { name: string; sortOrder?: number },
) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.name.localeCompare(b.name);

/** Nests groups under their parents and ledgers under their groups; ledgers sort by name. */
export function buildChartTree(
  groups: readonly TreeGroup[],
  ledgers: readonly TreeLedger[],
): ChartNode[] {
  const nodes = new Map<string, ChartNode>(
    groups.map((g) => [g.id, { ...g, children: [], ledgers: [] }]),
  );
  const roots: ChartNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    (parent ? parent.children : roots).push(node);
  }
  for (const l of ledgers) nodes.get(l.groupId)?.ledgers.push(l);
  const byName = (a: { name: string }, b: { name: string }) =>
    a.name.localeCompare(b.name);
  for (const node of nodes.values()) {
    node.children.sort(byGroupOrder);
    node.ledgers.sort(byName);
  }
  return roots.sort(byGroupOrder);
}
