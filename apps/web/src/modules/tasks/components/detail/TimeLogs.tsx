import { Button, Input } from "@boilerplate/ui-common";
import { X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { addTimeLog, deleteTimeLog, type TaskDetail } from "../../api";
import { useAction } from "../../hooks/useAction";
import { formatDate } from "../format";

const today = () => new Date().toLocaleDateString("en-CA");

export function TimeLogs({
  task,
  reload,
}: {
  task: TaskDetail;
  reload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const [minutes, setMinutes] = useState("");
  const [note, setNote] = useState("");
  const [spentOn, setSpentOn] = useState(today);
  const spent = task.timeLogs.reduce((sum, log) => sum + log.minutes, 0);

  return (
    <section className="flex flex-col gap-2">
      <h2>{t("tasks.detail.time")}</h2>
      <p>
        {t("tasks.detail.spent", { spent, estimate: task.estimateMinutes ?? "-" })}
      </p>
      {task.timeLogs.map((log) => (
        <p key={log.id} className="text-sm">
          {formatDate(log.spentOn)} · {log.minutes} · {log.userName} · {log.note}{" "}
          {log.userId === task.currentUserId && (
            <button
              type="button"
              aria-label={t("tasks.delete")}
              onClick={() => void run(() => deleteTimeLog(task.id, log.id)).then(reload)}
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </p>
      ))}
      <div className="flex flex-wrap items-end gap-2">
        <Input label={t("tasks.detail.minutes")} type="number" min={1} value={minutes} onChange={(e) => setMinutes(e.target.value)} />
        <Input label={t("tasks.detail.date")} type="date" value={spentOn} onChange={(e) => setSpentOn(e.target.value)} />
        <Input label={t("tasks.detail.note")} value={note} onChange={(e) => setNote(e.target.value)} />
        <Button
          variant="outline"
          disabled={!(Number(minutes) > 0) || !spentOn}
          onClick={() =>
            void run(() => addTimeLog(task.id, { minutes: Number(minutes), note, spentOn })).then(
              (ok) => {
                if (!ok) return;
                setMinutes("");
                setNote("");
                void reload();
              },
            )
          }
        >
          {t("tasks.detail.logTime")}
        </Button>
      </div>
    </section>
  );
}
