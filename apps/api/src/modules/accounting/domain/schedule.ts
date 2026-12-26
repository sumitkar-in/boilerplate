import type { StmtNode } from './statements';
import type { ColumnEntry } from './statement-rows';

/**
 * A statement section as schedule lines: a group's ledgers go to its schedule line, else its nearest parent's,
 * else the group's own name. `nodes` are in chart order, which is the order the lines come out in.
 */
export function scheduleEntries(
  section: string,
  nodes: readonly StmtNode[],
  scheduleOf: ReadonlyMap<string, string | null>,
  inherited: string | null = null,
): ColumnEntry[] {
  return nodes.flatMap((node) => {
    const own = scheduleOf.get(node.id) || inherited;
    const label = own || node.name;
    const amount = node.ledgers.reduce((s, l) => s + l.amount, 0n);
    return [
      ...(node.ledgers.length
        ? [{ section, id: label, name: label, amount }]
        : []),
      ...scheduleEntries(section, node.children, scheduleOf, own),
    ];
  });
}
