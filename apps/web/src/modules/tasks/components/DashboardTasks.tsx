import { Select } from "@boilerplate/ui-common";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { SavedViews } from "../../../core/components/SavedViews";
import { listProjects } from "../api";
import type { TaskListParams, TaskProject } from "../api/types";
import { useAction } from "../hooks/useAction";
import { DashboardPanel } from "./DashboardPanel";

const PANELS = ["open", "overdue", "week"] as const;
type Panel = (typeof PANELS)[number];
type Choice = { panels: Panel[]; projectId: string };

const STORED = "tasks.dashboard";
const DAY_MS = 86_400_000;
/** A calendar day where the reader is, `days` from today. */
const day = (days: number) =>
  new Date(Date.now() + days * DAY_MS).toLocaleDateString("en-CA");

function stored(): Choice {
  const fallback = { panels: [...PANELS], projectId: "" };
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(STORED) ?? "{}") };
  } catch {
    return fallback;
  }
}

/** Your own work on the dashboard: pick the panels and project, and save the choice as a view. */
export function DashboardTasks() {
  const { t } = useTranslation();
  const run = useAction();
  const [choice, setChoice] = useState<Choice>(stored);
  const [projects, setProjects] = useState<TaskProject[]>([]);
  useEffect(() => {
    void run(async () => setProjects(await listProjects()));
  }, [run]);
  useEffect(() => {
    localStorage.setItem(STORED, JSON.stringify(choice));
  }, [choice]);

  const base = { mine: true, projectId: choice.projectId || undefined };
  const params: Record<Panel, TaskListParams> = {
    open: { ...base, q: "is:open" },
    overdue: { ...base, overdue: true },
    // Today and the six days after it; late work has its own panel.
    week: { ...base, q: `is:open due>${day(-1)} due<${day(7)}` },
  };

  return (
    <section className="card flex flex-col gap-3">
      <h2 className="section-title">{t("tasks.widgets.title")}</h2>
      <div className="dashboard-tasks__filters flex flex-wrap items-end gap-3">
        <Select
          label={t("tasks.widgets.project")}
          value={choice.projectId}
          options={[
            { value: "", label: t("tasks.widgets.allProjects") },
            ...projects.map((p) => ({ value: p.id, label: p.name })),
          ]}
          onChange={(event) =>
            setChoice((c) => ({ ...c, projectId: event.target.value }))
          }
        />
        {PANELS.map((panel) => (
          <label key={panel} className="checkbox-row">
            <input
              type="checkbox"
              checked={choice.panels.includes(panel)}
              onChange={(event) =>
                setChoice((c) => ({
                  ...c,
                  panels: PANELS.filter((p) =>
                    p === panel ? event.target.checked : c.panels.includes(p),
                  ),
                }))
              }
            />
            <span>{t(`tasks.widgets.${panel}`)}</span>
          </label>
        ))}
        <SavedViews
          viewKey="tasks.dashboard"
          current={choice}
          onApply={(saved) => setChoice((c) => ({ ...c, ...saved }))}
        />
      </div>
      {!choice.panels.length && <p>{t("tasks.widgets.none")}</p>}
      <div className="metric-grid">
        {choice.panels.map((panel) => (
          <DashboardPanel
            key={panel}
            title={t(`tasks.widgets.${panel}`)}
            params={params[panel]}
          />
        ))}
      </div>
    </section>
  );
}
