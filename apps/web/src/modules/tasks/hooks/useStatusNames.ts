import { useEffect, useRef, useState } from "react";
import { listStatuses, type Task } from "../api";

/** What the statuses of these tasks are called in their own projects. Each project is asked for once. */
export function useStatusNames(tasks: Task[]) {
  const asked = useRef(new Set<string>());
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    for (const id of new Set(tasks.map((task) => task.projectId))) {
      if (asked.current.has(id)) continue;
      asked.current.add(id);
      listStatuses(id).then(
        (rows) =>
          setNames((known) => ({
            ...known,
            ...Object.fromEntries(rows.map((s) => [`${id}:${s.key}`, s.name])),
          })),
        // The key, made readable, stands in for a name that will not load.
        () => asked.current.delete(id),
      );
    }
  }, [tasks]);
  return (task: Task) =>
    names[`${task.projectId}:${task.status}`] ??
    task.status.replaceAll("_", " ");
}
