import type { ChartAccountRow, TreeGridNode } from "@boilerplate/ui-common";
import type { ChartNode } from "../api";

/** Groups first, then their ledgers, as rows for the ChartOfAccountsTree. */
export function toTreeNodes(
  nodes: ChartNode[],
): Array<TreeGridNode<ChartAccountRow>> {
  return nodes.map((g) => ({
    id: g.id,
    data: { id: g.id, kind: "group", name: g.name, nature: g.nature },
    children: [
      ...toTreeNodes(g.children),
      ...g.ledgers.map((l) => ({
        id: l.id,
        data: {
          id: l.id,
          kind: "ledger" as const,
          name: l.name,
          code: l.code,
          nature: l.nature,
          isSystem: l.isSystem,
        },
      })),
    ],
  }));
}
