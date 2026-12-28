import { DaySummary } from "../components/reports/DaySummary";
import { ReportExplorer } from "../components/reports/ReportExplorer";

/** One day at the counter at a glance, then reports over any date range. */
export function DayReportPage() {
  return (
    <div className="flex flex-col gap-4">
      <DaySummary />
      <ReportExplorer />
    </div>
  );
}
