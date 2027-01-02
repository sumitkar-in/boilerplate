import { ApiError, useToast } from "@boilerplate/ui-common";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  getTaskByKey,
  listSprints,
  updateTask,
  type TaskDetail,
  type TaskInput,
  type TaskSprint,
} from "../api";
import { useAction } from "./useAction";

type Loaded = {
  key: string;
  task: TaskDetail | null;
  error: "notFound" | "failed" | null;
};

export function useTaskDetail(taskKey: string) {
  const run = useAction();
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [sprints, setSprints] = useState<TaskSprint[]>([]);
  const newest = useRef(0);
  /** The key whose task is on screen. */
  const onScreen = useRef("");

  const reload = useCallback(async () => {
    const mine = ++newest.current;
    try {
      const task = await getTaskByKey(taskKey);
      if (mine !== newest.current) return;
      onScreen.current = taskKey;
      setLoaded({ key: taskKey, task, error: null });
    } catch (err) {
      if (mine !== newest.current) return;
      const gone = err instanceof ApiError && err.status === 404;
      // A refresh that fails leaves the page, and anything being written on it, as it was.
      if (!gone && onScreen.current === taskKey) {
        showToast(t("tasks.detail.stale"), "error");
        return;
      }
      onScreen.current = "";
      setLoaded({
        key: taskKey,
        task: null,
        error: gone ? "notFound" : "failed",
      });
    }
  }, [taskKey, showToast, t]);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

  const current = loaded?.key === taskKey ? loaded : null;
  const task = current?.task ?? null;
  // Only someone who can edit needs the sprints, and only they are allowed them.
  const canEdit = task?.access === "edit" || task?.access === "manage";
  useEffect(() => {
    if (canEdit) listSprints().then(setSprints, () => setSprints([]));
  }, [canEdit]);

  return {
    task,
    error: current?.error ?? null,
    reload,
    sprints: sprints.filter((s) => s.projectId === task?.projectId),
    /** Resolves to false when the change was refused. */
    update: async (patch: TaskInput) => {
      if (!task) return false;
      const ok = await run(() => updateTask(task.id, patch));
      await reload();
      return ok;
    },
  };
}
