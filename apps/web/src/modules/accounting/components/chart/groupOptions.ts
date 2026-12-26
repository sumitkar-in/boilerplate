import type { ChartNode, Nature } from "../../api";

export type GroupOption = {
  id: string;
  name: string;
  nature: Nature;
  parentId: string | null;
  schedule?: string | null;
  statementSection?: string | null;
};

/** Every group of the chart tree as a flat list, depth first, for the parent and group pickers. */
export function flattenGroups(nodes: ChartNode[]): GroupOption[] {
  return nodes.flatMap((g) => [
    {
      id: g.id,
      name: g.name,
      nature: g.nature,
      parentId: g.parentId,
      schedule: g.schedule,
      statementSection: g.statementSection,
    },
    ...flattenGroups(g.children),
  ]);
}

/** Drops empty and null optional values so the server's own defaults apply. */
export function compact<T extends Record<string, unknown>>(
  values: T,
): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(
      ([, v]) => v !== null && v !== undefined && v !== "",
    ),
  ) as Partial<T>;
}
