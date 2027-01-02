import { useAccess } from "@boilerplate/ui-common";
import { useShortcuts } from "../hooks/useShortcuts";
import { ShortcutHelp } from "../components/ShortcutHelp";
import { ProjectHealth } from "../components/ProjectHealth";
import { Link } from "react-router-dom";
import { GuestTasks } from "../components/GuestTasks";
import type { TaskStatus } from "@boilerplate/contracts";
import {
  Button,
  EmptyState,
  PageHeader,
  ProjectSidebarList,
  Tabs, useTenant } from "@boilerplate/ui-common";
import { Plus, Settings2, Clock, ChartColumn, Search } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { setProjectStarred } from "../api";
import { MyTasks } from "../components/MyTasks";
import { Roadmap } from "../components/schedule/Roadmap";
import { ProjectView } from "../components/ProjectView";
import { SettingsDialog } from "../components/settings/SettingsDialog";
import { useAction } from "../hooks/useAction";
import { useFilters } from "../hooks/useFilters";
import { useWorkspace } from "../hooks/useWorkspace";

export function TasksPage() {
  const { user } = useTenant();
  return user?.isGuest ? <GuestTasks /> : <Workbench />;
}

function Workbench() {
  const { t } = useTranslation();
  const run = useAction();
  const { isAdmin } = useAccess();
  const workspace = useWorkspace();
  const filters = useFilters();
  const [settingsFor, setSettingsFor] = useState<string | null>(null);
  const [creating, setCreating] = useState<TaskStatus | null>(null);
  const { project } = workspace;
  const [scope, setScope] = useState("project");
  const [help, setHelp] = useState(false);
  useShortcuts((shortcut) => {
    if (shortcut === "help") setHelp(true);
    else if (shortcut === "board" || shortcut === "list")
      workspace.setView(shortcut);
    else if (shortcut === "search")
      document.querySelector<HTMLInputElement>("[data-task-search]")?.focus();
    else if (project && !project.archivedAt) setCreating("");
  });

  return (
    <section
      aria-label={t("tasks.title")}
      className="grid grid-cols-1 overflow-hidden rounded-lg border border-[var(--border)] lg:grid-cols-[220px_minmax(0,1fr)]"
    >
      <ProjectSidebarList
        title={t("tasks.project.list")}
        projects={workspace.activeProjects}
        selectedId={project?.id ?? ""}
        onSelect={workspace.selectProject}
        onCreateProject={() => setSettingsFor("")}
        onToggleStar={(id) => {
          const starred = !workspace.projects.find((p) => p.id === id)?.starred;
          void run(() => setProjectStarred(id, starred)).then(workspace.reload);
        }}
      />
      <div className="flex min-w-0 flex-col gap-3 p-4">
        <PageHeader
          title={project?.name ?? t("tasks.title")}
          subtitle={project?.code}
          actions={
            <div className="flex max-md:flex-wrap max-md:items-center gap-2">
              {project && (
                <ProjectHealth key={project.id} projectId={project.id} />
              )}
              <Link to="/tasks/portfolios" className="text-sm">
                {t("tasks.portfolio.title")}
              </Link>
              {isAdmin && (
                <Link to="/tasks/workload" className="text-sm">
                  {t("tasks.workload.title")}
                </Link>
              )}
              <Link to="/tasks/exports" className="text-sm">
                {t("tasks.exports.title")}
              </Link>
              <Link to="/tasks/requests" className="text-sm">
                {t("tasks.requests.title")}
              </Link>
              <Link to="/tasks/search" className="flex items-center gap-1 text-sm">
                <Search size={14} aria-hidden="true" />
                {t("tasks.find.title")}
              </Link>
              <Link to="/tasks/reports" className="flex items-center gap-1 text-sm">
                <ChartColumn size={14} aria-hidden="true" />
                {t("tasks.reports.title")}
              </Link>
              <Link to="/tasks/timesheets" className="flex items-center gap-1 text-sm">
                <Clock size={14} aria-hidden="true" />
                {t("tasks.timesheets.title")}
              </Link>
              <Button variant="outline" size="sm" onClick={() => setSettingsFor(project?.id ?? "")}>
                <Settings2 size={14} aria-hidden="true" />
                {t("tasks.settings")}
              </Button>
              <Button variant="primary" size="sm" disabled={!project || !!project.archivedAt} onClick={() => setCreating("")}>
                <Plus size={14} aria-hidden="true" />
                {t("tasks.newTask")}
              </Button>
            </div>
          }
        />
        <Tabs
          items={["project", "mine", "roadmap"].map((id) => ({
            id,
            label: t(`tasks.scope.${id}`),
          }))}
          activeId={scope}
          onChange={setScope}
        />
        {scope === "mine" && <MyTasks />}
        {scope === "roadmap" && <Roadmap />}
        {scope !== "project" ? null : project ? (
          <>
            <Tabs
              items={["board", "list", "calendar", "timeline", "gantt", "sprints"].map((id) => ({ id, label: t(`tasks.view.${id}`) }))}
              activeId={workspace.view}
              onChange={workspace.setView}
            />
            <ProjectView
              key={project.id}
              project={project}
              workspace={workspace}
              filters={filters}
              creating={creating}
              onCreate={setCreating}
              statusVersion={settingsFor}
            />
          </>
        ) : (
          <EmptyState
            title={t("tasks.project.none")}
            description={t("tasks.project.noneHint")}
            action={
              <Button variant="primary" size="sm" onClick={() => setSettingsFor("")}>
                {t("tasks.project.new")}
              </Button>
            }
          />
        )}
      </div>
      {help && <ShortcutHelp onClose={() => setHelp(false)} />}
      {settingsFor !== null && (
        <SettingsDialog workspace={workspace} initialId={settingsFor} onClose={() => setSettingsFor(null)} />
      )}
    </section>
  );
}
