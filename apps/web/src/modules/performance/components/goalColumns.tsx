import type { TFunction } from "i18next";
import type { AdvancedTableColumn } from "@boilerplate/ui-common";
import type { Goal, GoalView } from "../api/performance";
import { GoalActions } from "./GoalActions";

export function goalColumns(
  t: TFunction,
  view: GoalView,
  reload: () => void,
): AdvancedTableColumn<Goal>[] {
  const col = (key: string, value: (g: Goal) => string) => ({
    key,
    title: t(`performance.goals.${key}`),
    getValue: value,
    filterable: false,
    sortable: false,
  });
  return [
    ...(view === "mine" ? [] : [col("employee", (g) => g.employeeName)]),
    col("title", (g) => g.title),
    col("kind", (g) => t(`performance.goals.kinds.${g.kind}`)),
    col("progress", (g) =>
      t("performance.goals.progressText", {
        current: g.currentValue,
        target: g.targetValue,
        unit: g.unit,
        percent: g.progress,
      }),
    ),
    col("weight", (g) => String(g.weight)),
    col("dueOn", (g) => g.dueOn ?? ""),
    {
      ...col("status", (g) => t(`performance.goals.statuses.${g.status}`)),
      render: (g: Goal) => <GoalActions view={view} goal={g} onDone={reload} />,
    },
  ];
}
