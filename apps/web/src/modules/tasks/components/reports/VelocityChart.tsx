import type { TaskProjectReport } from "@boilerplate/contracts";
import { useTranslation } from "react-i18next";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { TOOLTIP } from "./tooltip";

const HEIGHT = 220;

export function VelocityChart({
  velocity,
}: {
  velocity: TaskProjectReport["velocity"];
}) {
  const { t } = useTranslation();
  return (
    <ResponsiveContainer width="100%" height={HEIGHT}>
      <BarChart data={velocity}>
        <CartesianGrid stroke="var(--border)" vertical={false} />
        <XAxis dataKey="sprint" />
        <YAxis allowDecimals={false} width={32} />
        <Tooltip {...TOOLTIP} />
        <Bar
          dataKey="points"
          name={t("tasks.reports.points")}
          fill="var(--report-1)"
          radius={[4, 4, 0, 0]}
          maxBarSize={48}
          isAnimationActive={false}
        />
      </BarChart>
    </ResponsiveContainer>
  );
}
