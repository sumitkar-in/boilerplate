import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Button, StatusPill, useAsyncData } from "@boilerplate/ui-common";
import { finishTask, myTasks } from "../api/onboarding";
import { Line, Section } from "./Section";
import { useAct } from "./useAct";

export function MyTasks({ version }: { version: number }) {
  const { t } = useTranslation();
  const act = useAct();
  const load = useCallback(() => {
    void version;
    return myTasks();
  }, [version]);
  const { data, reload } = useAsyncData(load, t("onboarding.loadFailed"));

  return (
    <Section title={t("onboarding.mine.tasks")}>
      {data?.rows.length === 0 && <p>{t("onboarding.empty")}</p>}
      <ul>
        {data?.rows.map((task) => (
          <Line
            key={task.id}
            title={task.title}
            detail={[
              t("onboarding.due", { date: task.dueOn }),
              t(`onboarding.kinds.${task.kind}`),
              task.startsAt && new Date(task.startsAt).toLocaleString(),
            ]
              .filter(Boolean)
              .join(" · ")}
          >
            {task.status === "pending" ? (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void act(() => finishTask(task.id)).then(reload)}
              >
                {t("onboarding.markDone")}
              </Button>
            ) : (
              <StatusPill
                tone="success"
                label={t(`onboarding.taskStatuses.${task.status}`)}
              />
            )}
          </Line>
        ))}
      </ul>
    </Section>
  );
}
