import { Select } from "@boilerplate/ui-common";
import { X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  addTaskShare,
  listProjects,
  listTaskShares,
  removeTaskShare,
  type TaskDetail,
  type TaskProject,
  type TaskShare,
} from "../../api";
import { useAction } from "../../hooks/useAction";
import { projectLabel } from "../format";

/** Other projects this task is shown in. They can view it, not change it. */
export function Shares({ task }: { task: TaskDetail }) {
  const { t } = useTranslation();
  const run = useAction();
  const [shares, setShares] = useState<TaskShare[]>([]);
  const [projects, setProjects] = useState<TaskProject[]>([]);
  const reload = useCallback(async () => {
    await run(async () => setShares(await listTaskShares(task.id)));
  }, [task.id, run]);

  useEffect(() => {
    void Promise.resolve().then(reload);
    void run(async () => setProjects(await listProjects()));
  }, [reload, run]);

  const act = async (work: () => Promise<unknown>) => {
    if (await run(work)) await reload();
  };
  const taken = new Set([task.projectId, ...shares.map((s) => s.projectId)]);

  return (
    <section aria-label={t("tasks.shares.title")}>
      <h3>{t("tasks.shares.title")}</h3>
      {shares.map((share) => (
        <p key={share.projectId} className="flex items-center gap-2 text-sm">
          {share.name}
          <button
            type="button"
            aria-label={t("tasks.delete")}
            onClick={() =>
              void act(() => removeTaskShare(task.id, share.projectId))
            }
          >
            <X size={13} aria-hidden="true" />
          </button>
        </p>
      ))}
      <Select
        label={t("tasks.shares.add")}
        value=""
        options={[
          { value: "", label: t("tasks.shares.choose") },
          ...projects
            .filter((p) => !p.archivedAt && !taken.has(p.id))
            .map((p) => ({ value: p.id, label: projectLabel(p) })),
        ]}
        onChange={(e) =>
          e.target.value &&
          void act(() => addTaskShare(task.id, e.target.value))
        }
      />
    </section>
  );
}
