import type { TaskFlowDay } from "@boilerplate/contracts";
import { useTranslation } from "react-i18next";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TOOLTIP } from "./tooltip";

const HEIGHT = 260;
/** Bottom of the stack first, so finished work reads as the growing base. */
const SERIES = [
  ["done", "var(--report-1)"],
  ["inProgress", "var(--report-2)"],
  ["todo", "var(--report-3)"],
] as const;

/** Cumulative flow; the top edge is scope and the bottom band the burnup. */
export function FlowChart({ flow }: { flow: TaskFlowDay[] }) {
  const { t } = useTranslation();
  return (
    <>
      <ul className="flex flex-wrap gap-4 text-sm">
        {SERIES.map(([key, color]) => (
          <li key={key} className="flex items-center gap-1">
            <span
              aria-hidden="true"
              className="inline-block h-3 w-3 rounded-sm"
              style={{ background: color }}
            />
            {t(`tasks.reports.${key}`)}
          </li>
        ))}
      </ul>
      <ResponsiveContainer width="100%" height={HEIGHT}>
        <AreaChart data={flow}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis dataKey="date" minTickGap={32} />
          <YAxis allowDecimals={false} width={32} />
          <Tooltip {...TOOLTIP} />
          {SERIES.map(([key, color]) => (
            <Area
              key={key}
              dataKey={key}
              name={t(`tasks.reports.${key}`)}
              stackId="flow"
              fill={color}
              stroke="var(--bg)"
              strokeWidth={2}
              fillOpacity={1}
              isAnimationActive={false}
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </>
  );
}
