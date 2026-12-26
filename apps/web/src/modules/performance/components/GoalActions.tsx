import { useState } from "react";
import { useTranslation } from "react-i18next";
import { GOAL_STATUSES } from "@boilerplate/contracts";
import { Button, Input, Select } from "@boilerplate/ui-common";
import {
  changeGoal,
  recordProgress,
  type Goal,
  type GoalView,
} from "../api/performance";
import { useAct } from "./useAct";

/** Recording how far along a goal is, and closing it. */
export function GoalActions({
  view,
  goal,
  onDone,
}: {
  view: GoalView;
  goal: Goal;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const act = useAct();
  const [value, setValue] = useState("");
  const run = async (work: () => Promise<unknown>) => {
    if (!(await act(work))) return;
    setValue("");
    onDone();
  };
  return (
    <span className="flex items-center gap-2">
      {goal.status === "active" && (
        <>
          <Input
            type="number"
            aria-label={t("performance.goals.progress")}
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <Button
            size="sm"
            variant="ghost"
            disabled={!value}
            onClick={() =>
              void run(() =>
                recordProgress(view, goal.id, { value: Number(value) }),
              )
            }
          >
            {t("performance.goals.record")}
          </Button>
        </>
      )}
      <Select
        aria-label={t("performance.goals.status")}
        value={goal.status}
        disabled={goal.canEdit === false}
        onChange={(e) =>
          void run(() => changeGoal(view, goal.id, { status: e.target.value }))
        }
        options={GOAL_STATUSES.map((s) => ({
          value: s,
          label: t(`performance.goals.statuses.${s}`),
        }))}
      />
    </span>
  );
}
