import { useConfirm } from "../../hooks/useConfirm";
import { Button } from "@boilerplate/ui-common";
import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  listRecurrences,
  removeRecurrence,
  setRecurrenceActive,
  type TaskRecurrence,
} from "../../api";
import { useAction } from "../../hooks/useAction";

/** The project's repeating tasks. They are set up on a task's own page. */
export function RecurrencesEditor({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const run = useAction();
  const { ask, dialog } = useConfirm();
  const [rows, setRows] = useState<TaskRecurrence[]>([]);
  const reload = useCallback(async () => {
    await run(async () => setRows(await listRecurrences(projectId)));
  }, [projectId, run]);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

  const act = async (work: () => Promise<unknown>) => {
    if (await run(work)) await reload();
  };
  if (!rows.length) return null;

  return (
    <section aria-label={t("tasks.repeating.title")} className="flex flex-col gap-2">
      <h3>{t("tasks.repeating.title")}</h3>
      {dialog}
      {rows.map((row) => (
        <div key={row.id} className="flex items-center gap-2 text-sm">
          <span className="flex-1">
            {row.content.title} · {row.every} ×{" "}
            {t(`tasks.reuse.frequency.${row.frequency}`)} ·{" "}
            {t("tasks.repeating.next", { date: row.nextOn })}
            {row.lastError && ` · ${row.lastError}`}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              void act(() => setRecurrenceActive(row.id, !row.active))
            }
          >
            {t(row.active ? "tasks.repeating.pause" : "tasks.repeating.resume")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            aria-label={t("tasks.delete")}
            onClick={() =>
              ask(t("tasks.confirm.repeat", { name: row.content.title }), () =>
                act(() => removeRecurrence(row.id)),
              )
            }
          >
            <Trash2 size={13} aria-hidden="true" />
          </Button>
        </div>
      ))}
    </section>
  );
}
