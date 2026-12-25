import { createContext, useCallback, useEffect, useState } from "react";
import { listStatuses, type TaskStatusRow } from "../api";
import { useAction } from "./useAction";

/** The statuses of the project on screen, for the pickers below it. */
export const StatusesContext = createContext<TaskStatusRow[]>([]);

/** `version` changes when the statuses may have changed. */
export function useStatuses(projectId: string | undefined, version?: unknown) {
  const run = useAction();
  const [rows, setRows] = useState<{ of: string; rows: TaskStatusRow[] }>({
    of: "",
    rows: [],
  });
  const reload = useCallback(async () => {
    if (!projectId) return;
    await run(async () =>
      setRows({ of: projectId, rows: await listStatuses(projectId) }),
    );
  }, [projectId, run]);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload, version]);

  return { statuses: rows.of === projectId ? rows.rows : NONE, reload };
}

const NONE: TaskStatusRow[] = [];
