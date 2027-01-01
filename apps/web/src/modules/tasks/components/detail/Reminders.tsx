import { useBusy } from "../../hooks/useBusy";
import { Button, Input } from "@boilerplate/ui-common";
import { Trash2 } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  addReminder,
  listReminders,
  removeReminder,
  type TaskReminder,
} from "../../api";
import { useAction } from "../../hooks/useAction";

/** Your own reminders about this task, sent to your sign-in email. */
export function Reminders({ taskId }: { taskId: string }) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const [rows, setRows] = useState<TaskReminder[]>([]);
  const [at, setAt] = useState("");
  const reload = useCallback(async () => {
    await run(async () => setRows(await listReminders(taskId)));
  }, [taskId, run]);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

  const act = async (work: () => Promise<unknown>) => {
    if (await run(work)) await reload();
  };

  return (
    <section aria-label={t("tasks.reminders.title")}>
      <h3>{t("tasks.reminders.title")}</h3>
      {rows.map((r) => (
        <div key={r.id} className="flex items-center gap-2 text-sm">
          <span>{new Date(r.remindAt).toLocaleString()}</span>
          <Button
            variant="ghost"
            size="sm"
            aria-label={t("tasks.delete")}
            onClick={() => void act(() => removeReminder(taskId, r.id))}
          >
            <Trash2 size={13} aria-hidden="true" />
          </Button>
        </div>
      ))}
      <div className="flex flex-wrap items-end gap-2">
        <Input
          label={t("tasks.reminders.when")}
          type="datetime-local"
          value={at}
          onChange={(e) => setAt(e.target.value)}
        />
        <Button
          variant="outline"
          size="sm"
          disabled={busy || !at}
          onClick={() =>
            void once(() =>
              act(async () => {
                await addReminder(taskId, new Date(at).toISOString());
                setAt("");
              }),
            )
          }
        >
          {t("tasks.add")}
        </Button>
      </div>
      <p className="text-xs opacity-70">{t("tasks.reminders.hint")}</p>
    </section>
  );
}
