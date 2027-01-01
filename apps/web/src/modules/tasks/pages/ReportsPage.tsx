import { RiskTable } from "../components/reports/RiskTable";
import {
  TASK_REPORT_DAYS,
  type TaskDurationStats,
  type TaskProjectReport,
} from "@boilerplate/contracts";
import { Select } from "@boilerplate/ui-common";
import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { getProjectReport, listProjects, type TaskProject } from "../api";
import { projectLabel } from "../components/format";
import { FlowChart } from "../components/reports/FlowChart";
import { FlowTable, WorkloadTable } from "../components/reports/ReportTables";
import { VelocityChart } from "../components/reports/VelocityChart";
import { useAction } from "../hooks/useAction";
import { useLatest } from "../hooks/useLatest";

const RANGES = [
  TASK_REPORT_DAYS.min,
  TASK_REPORT_DAYS.default,
  TASK_REPORT_DAYS.max / 2,
  TASK_REPORT_DAYS.max,
];

function Duration({
  label,
  stats,
}: {
  label: string;
  stats: TaskDurationStats;
}) {
  const { t } = useTranslation();
  return (
    <div className="card">
      <p>{label}</p>
      <strong>
        {stats.medianDays === null
          ? "-"
          : t("tasks.reports.days", { count: stats.medianDays })}
      </strong>
      <p className="text-sm">
        {t("tasks.reports.average", {
          average: stats.averageDays ?? "-",
          count: stats.count,
        })}
      </p>
    </div>
  );
}

export function ReportsPage() {
  const { t } = useTranslation();
  const run = useAction();
  const latest = useLatest();
  const [projects, setProjects] = useState<TaskProject[]>([]);
  const [projectId, setProjectId] = useState("");
  const [days, setDays] = useState<number>(TASK_REPORT_DAYS.default);
  const [report, setReport] = useState<TaskProjectReport | null>(null);

  useEffect(() => {
    void run(async () => {
      const all = await listProjects();
      setProjects(all);
      setProjectId((id) => id || (all[0]?.id ?? ""));
    });
  }, [run]);
  const load = useCallback(async () => {
    if (projectId)
      await latest(() => getProjectReport(projectId, days), setReport);
  }, [projectId, days, latest]);
  useEffect(() => {
    void Promise.resolve().then(load);
  }, [load]);

  return (
    <section className="flex flex-col gap-4">
      <Link to="/tasks" className="flex items-center gap-1 text-sm">
        <ArrowLeft size={14} aria-hidden="true" /> {t("tasks.timesheets.back")}
      </Link>
      <h1>{t("tasks.reports.title")}</h1>
      <div className="flex flex-wrap gap-2">
        <Select
          label={t("tasks.project.name")}
          value={projectId}
          options={projects.map((p) => ({
            value: p.id,
            label: projectLabel(p),
          }))}
          onChange={(e) => setProjectId(e.target.value)}
        />
        <Select
          label={t("tasks.reports.range")}
          value={String(days)}
          options={RANGES.map((n) => ({
            value: String(n),
            label: t("tasks.reports.days", { count: n }),
          }))}
          onChange={(e) => setDays(Number(e.target.value))}
        />
      </div>
      {report && (
        <>
          <div className="flex flex-wrap gap-2">
            <div className="card">
              <p>{t("tasks.reports.progress")}</p>
              <strong>
                {report.progress.done} / {report.progress.total}
              </strong>
              <p className="text-sm">
                {t("tasks.reports.overdue")}: {report.progress.overdue}
              </p>
            </div>
            <Duration label={t("tasks.reports.cycle")} stats={report.cycle} />
            <Duration label={t("tasks.reports.lead")} stats={report.lead} />
          </div>
          <div className="card">
            <h2>{t("tasks.risk.title")}</h2>
            <RiskTable rows={report.atRisk} />
          </div>
          <div className="card">
            <h2>{t("tasks.reports.flow")}</h2>
            <FlowChart flow={report.flow} />
            <FlowTable flow={report.flow} />
          </div>
          {report.velocity.length > 0 && (
            <div className="card">
              <h2>{t("tasks.reports.velocity")}</h2>
              <VelocityChart velocity={report.velocity} />
            </div>
          )}
          <div className="card">
            <h2>{t("tasks.reports.workload")}</h2>
            <WorkloadTable rows={report.workload} />
          </div>
        </>
      )}
    </section>
  );
}
