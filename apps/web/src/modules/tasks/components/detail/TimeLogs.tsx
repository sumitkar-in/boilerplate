import { TASK_INPUT_LIMITS } from "@boilerplate/contracts";
import { useConfirm } from "../../hooks/useConfirm";
import { useBusy } from "../../hooks/useBusy";
import { Button, Input } from "@boilerplate/ui-common";
import { X } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { addTimeLog, deleteTimeLog, type TaskDetail } from "../../api";
import { useAction } from "../../hooks/useAction";
import { formatDate } from "../format";
import { today } from "../format-day";
import { Timer } from "./Timer";

export function TimeLogs({
  task,
  reload,
}: {
  task: TaskDetail;
  reload: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { ask, dialog } = useConfirm();
  const { busy, once } = useBusy();
  const [minutes, setMinutes] = useState("");
  const [note, setNote] = useState("");
  const [spentOn, setSpentOn] = useState(today);
  const [billable, setBillable] = useState(false);
  const spent = task.timeLogs.reduce((sum, log) => sum + log.minutes, 0);

  return (
    <section className="flex flex-col gap-2">
      <h2>{t("tasks.detail.time")}</h2>
      {dialog}
      <p>
        {t("tasks.detail.spent", { spent, estimate: task.estimateMinutes ?? "-" })}
      </p>
      {task.timeLogs.map((log) => (
        <p key={log.id} className="text-sm">
          {formatDate(log.spentOn)} · {log.minutes} · {log.userName} · {log.note}{" "}
          {log.billable && `· ${t("tasks.timer.billable")} `}
          {log.userId === task.currentUserId && (
            <button
              type="button"
              aria-label={t("tasks.delete")}
              onClick={() =>
                ask(t("tasks.confirm.time", { minutes: log.minutes }), () =>
                  run(() => deleteTimeLog(task.id, log.id)).then(reload),
                )
              }
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </p>
      ))}
      <div className="flex flex-wrap items-end gap-2">
        <Input
          label={t("tasks.detail.minutes")}
          type="number"
          min={1}
          value={minutes}
          onChange={(e) => setMinutes(e.target.value)}
        />
        <Input
          label={t("tasks.detail.date")}
          type="date"
          value={spentOn}
          onChange={(e) => setSpentOn(e.target.value)}
        />
        <Input
          label={t("tasks.detail.note")}
          maxLength={TASK_INPUT_LIMITS.timeNote}
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={billable}
            onChange={(e) => setBillable(e.target.checked)}
          />
          {t("tasks.timer.billable")}
        </label>
        <Button
          variant="outline"
          disabled={busy || !(Number(minutes) > 0) || !spentOn}
          onClick={() =>
            void once(() =>
              run(() =>
                addTimeLog(task.id, {
                  minutes: Number(minutes),
                  note,
                  spentOn,
                  billable,
                }),
              ).then((ok) => {
                if (!ok) return;
                setMinutes("");
                setNote("");
                void reload();
              }),
            )
          }
        >
          {t("tasks.detail.logTime")}
        </Button>
      </div>
      <Timer
        taskId={task.id}
        note={note}
        billable={billable}
        onLogged={reload}
      />
    </section>
  );
}
