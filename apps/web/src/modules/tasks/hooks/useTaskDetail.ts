import { ApiError } from "@boilerplate/ui-common";
import { useCallback, useEffect, useState } from "react";
import {
  getTaskByKey,
  listSprints,
  updateTask,
  type TaskDetail,
  type TaskInput,
  type TaskSprint,
} from "../api";
import { useAction } from "./useAction";

export function useTaskDetail(taskKey: string) {
  const run = useAction();
  const [task, setTask] = useState<TaskDetail | null>(null);
  const [sprints, setSprints] = useState<TaskSprint[]>([]);
  const [error, setError] = useState<"notFound" | "failed" | null>(null);

  const reload = useCallback(async () => {
    try {
      setTask(await getTaskByKey(taskKey));
      setError(null);
    } catch (err) {
      setError(
        err instanceof ApiError && err.status === 404 ? "notFound" : "failed",
      );
    }
  }, [taskKey]);

  useEffect(() => {
    void Promise.resolve().then(reload);
    listSprints().then(setSprints, () => setSprints([]));
  }, [reload]);

  const current = task?.taskKey === taskKey.toUpperCase() ? task : null;

  return {
    task: current,
    error,
    reload,
    sprints: sprints.filter((s) => s.projectId === current?.projectId),
    update: async (patch: TaskInput) => {
      if (!current) return;
      await run(() => updateTask(current.id, patch));
      await reload();
    },
  };
}
