export type PathTask = { id: string; duration: number };
export type PathLink = { from: string; to: string };

/**
 * The critical path method: the tasks with no slack in the longest chain of blockers.
 * Tasks in a circle of blockers, or waiting on one, have no order and are left out.
 */
export function criticalPath(tasks: PathTask[], links: PathLink[]) {
  const duration = new Map(tasks.map((t) => [t.id, t.duration]));
  const after = new Map<string, string[]>(tasks.map((t) => [t.id, []]));
  const waiting = new Map<string, number>(tasks.map((t) => [t.id, 0]));
  for (const { from, to } of links) {
    if (!duration.has(from) || !duration.has(to)) continue;
    after.get(from)!.push(to);
    waiting.set(to, waiting.get(to)! + 1);
  }
  const order = tasks.map((t) => t.id).filter((id) => !waiting.get(id));
  const earliest = new Map<string, number>();
  for (let i = 0; i < order.length; i += 1) {
    const id = order[i];
    const finish = (earliest.get(id) ?? 0) + duration.get(id)!;
    earliest.set(id, finish);
    for (const next of after.get(id)!) {
      // Until a task is ordered this holds its earliest start.
      earliest.set(next, Math.max(earliest.get(next) ?? 0, finish));
      waiting.set(next, waiting.get(next)! - 1);
      if (!waiting.get(next)) order.push(next);
    }
  }
  const length = Math.max(0, ...order.map((id) => earliest.get(id)!));
  const ordered = new Set(order);
  const latest = new Map<string, number>();
  for (const id of [...order].reverse()) {
    const starts = after
      .get(id)!
      .filter((next) => ordered.has(next))
      .map((next) => latest.get(next)! - duration.get(next)!);
    latest.set(id, Math.min(length, ...starts));
  }
  return {
    ids: order.filter((id) => latest.get(id) === earliest.get(id)),
    length,
    cycle: order.length < tasks.length,
  };
}
