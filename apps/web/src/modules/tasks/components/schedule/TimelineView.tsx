import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Employee } from "../../../employees/api";
import { useSchedule } from "../../hooks/useSchedule";
import { Chart, type ChartRow } from "./Chart";
import { monthRange } from "./dates";
import { MonthNav } from "./MonthNav";
import { PlanPanel } from "./PlanPanel";

const MONTHS = 3;

/** Timeline: who is doing what, when. Gantt: every task in date order, with what blocks what. */
export function TimelineView({
  projectId,
  gantt,
  employeeById,
}: {
  projectId: string;
  gantt: boolean;
  employeeById: Map<string, Employee>;
}) {
  const { t } = useTranslation();
  const [offset, setOffset] = useState(0);
  const { from, to } = monthRange(offset, MONTHS);
  const { rows, truncated } = useSchedule(projectId, from, to);
  const toRow = (item: (typeof rows)[number]): ChartRow => ({
    id: item.id,
    label: `${item.taskKey} ${item.title}`,
    item,
  });
  const lanes = [...new Set(rows.map((r) => r.assigneeId ?? ""))];
  const chart = gantt
    ? rows.map(toRow)
    : lanes.flatMap((lane) => [
        {
          id: `lane-${lane}`,
          label: lane
            ? (employeeById.get(lane)?.name ?? t("tasks.unknownPerson"))
            : t("tasks.unassigned"),
        },
        ...rows.filter((r) => (r.assigneeId ?? "") === lane).map(toRow),
      ]);

  return (
    <section
      aria-label={t(`tasks.view.${gantt ? "gantt" : "timeline"}`)}
      className="flex flex-col gap-2"
    >
      <MonthNav
        label={`${from} – ${to}`}
        onMove={(step) => setOffset((o) => o + step)}
      />
      {rows.length ? (
        <Chart rows={chart} from={from} to={to} arrows={gantt} />
      ) : (
        <p>{t("tasks.schedule.nothing")}</p>
      )}
      {gantt && <PlanPanel projectId={projectId} />}
      {truncated && <p className="text-xs">{t("tasks.schedule.truncated")}</p>}
    </section>
  );
}
