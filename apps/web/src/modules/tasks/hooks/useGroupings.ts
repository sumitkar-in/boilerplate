import { createContext, useCallback, useEffect, useState } from "react";
import { listGroupings, type TaskGrouping } from "../api";
import { useAction } from "./useAction";

/** The groups of the project on screen, for the pickers below it. */
export const GroupingsContext = createContext<TaskGrouping[]>([]);

const NONE: TaskGrouping[] = [];

/** `version` changes when the groups may have changed. */
export function useGroupings(projectId: string | undefined, version?: unknown) {
  const run = useAction();
  const [state, setState] = useState<{ of: string; rows: TaskGrouping[] }>({
    of: "",
    rows: NONE,
  });
  const reload = useCallback(async () => {
    if (!projectId) return;
    await run(async () =>
      setState({ of: projectId, rows: await listGroupings(projectId) }),
    );
  }, [projectId, run]);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload, version]);

  return { groupings: state.of === projectId ? state.rows : NONE, reload };
}
