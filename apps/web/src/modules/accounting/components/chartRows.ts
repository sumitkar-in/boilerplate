import type { ChartAccountRow, TreeGridNode } from "@boilerplate/ui-common";
import type { ChartBalances, ChartNode } from "../api";

/** Groups first, then their ledgers, as rows for the ChartOfAccountsTree. */
export function toTreeNodes(
  nodes: ChartNode[],
  balances?: ChartBalances | null,
): Array<TreeGridNode<ChartAccountRow>> {
  const byLedger = new Map(balances?.rows.map((b) => [b.ledgerId, b]));
  return nodes.map((g) => ({
    id: g.id,
    data: { id: g.id, kind: "group", name: g.name, nature: g.nature },
    children: [
      ...toTreeNodes(g.children, balances),
      ...g.ledgers.map((l) => ({
        id: l.id,
        data: {
          id: l.id,
          kind: "ledger" as const,
          name: l.name,
          code: l.code,
          nature: l.nature,
          isSystem: l.isSystem,
          inactive: !l.isActive,
          // A ledger with no entries is at zero, once balances are known.
          ...(balances
            ? {
                openingMinor: byLedger.get(l.id)?.openingMinor ?? "0",
                balanceMinor: byLedger.get(l.id)?.balanceMinor ?? "0",
              }
            : {}),
        },
      })),
    ],
  }));
}
