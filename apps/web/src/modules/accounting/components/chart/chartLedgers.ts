import type { ChartLedger, ChartNode } from "../../api";

export const chartLedgers = (nodes: ChartNode[]): ChartLedger[] =>
  nodes.flatMap((g) => [...g.ledgers, ...chartLedgers(g.children)]);
