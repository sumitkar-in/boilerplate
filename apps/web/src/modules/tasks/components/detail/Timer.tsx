import { useBusy } from "../../hooks/useBusy";
import { Button } from "@boilerplate/ui-common";
import { Play, Square, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  discardTimer,
  getTimer,
  startTimer,
  stopTimer,
  type TaskTimer,
} from "../../api";
import { useAction } from "../../hooks/useAction";
import { today } from "../format-day";

export function Timer({
  taskId,
  note,
  billable,
  onLogged,
}: {
  taskId: string;
  note: string;
  billable: boolean;
  onLogged: () => Promise<void>;
}) {
  const { t } = useTranslation();
  const run = useAction();
  const { busy, once } = useBusy();
  const [timer, setTimer] = useState<TaskTimer | null>(null);
  const reload = useCallback(async () => {
    await run(async () => setTimer((await getTimer()).timer));
  }, [run]);
  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);
  const act = async (work: () => Promise<unknown>) => {
    if (await run(work)) await reload();
  };

  if (!timer)
    return (
      <Button
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={() => void once(() => act(() => startTimer(taskId)))}
      >
        <Play size={13} aria-hidden="true" /> {t("tasks.timer.start")}
      </Button>
    );
  return (
    <div role="status" className="flex flex-wrap items-center gap-2 text-sm">
      <span>
        {t("tasks.timer.since", {
          time: new Date(timer.startedAt).toLocaleTimeString(),
        })}{" "}
        {timer.taskId !== taskId && (
          <Link to={`/tasks/${timer.taskKey}`}>{timer.taskKey}</Link>
        )}
      </span>
      <Button
        variant="primary"
        size="sm"
        disabled={busy}
        onClick={() =>
          void once(() =>
            act(() => stopTimer({ spentOn: today(), note, billable })).then(
              onLogged,
            ),
          )
        }
      >
        <Square size={13} aria-hidden="true" /> {t("tasks.timer.stop")}
      </Button>
      <Button
        variant="ghost"
        size="sm"
        aria-label={t("tasks.timer.discard")}
        onClick={() => void act(discardTimer)}
      >
        <X size={13} aria-hidden="true" />
      </Button>
    </div>
  );
}
