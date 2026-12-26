import type { ChartNode } from "../../api";
import type { GroupOption } from "./groupOptions";

export type GroupRow = GroupOption & { depth: number; siblings: string[] };

/** The chart's groups in the order shown, each knowing the ids it can swap places with. */
export function groupRows(nodes: ChartNode[], depth = 0): GroupRow[] {
  const siblings = nodes.map((g) => g.id);
  return nodes.flatMap((g) => [
    {
      id: g.id,
      name: g.name,
      nature: g.nature,
      parentId: g.parentId,
      schedule: g.schedule,
      statementSection: g.statementSection,
      depth,
      siblings,
    },
    ...groupRows(g.children, depth + 1),
  ]);
}
