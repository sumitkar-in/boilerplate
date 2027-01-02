import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  listFields,
  listProjects,
  listSprints,
  type TaskCustomField,
  type TaskProject,
  type TaskSprint,
} from "../api";
import { useAction } from "./useAction";

/** Projects, sprints and fields, plus the selected project and view, both kept in the URL. */
export function useWorkspace() {
  const run = useAction();
  const [params, setParams] = useSearchParams();
  const [projects, setProjects] = useState<TaskProject[] | null>(null);
  const [sprints, setSprints] = useState<TaskSprint[]>([]);
  const [fields, setFields] = useState<TaskCustomField[]>([]);

  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    await run(async () => {
      const [nextProjects, nextSprints, nextFields] = await Promise.all([
        listProjects(),
        listSprints(),
        listFields(),
      ]);
      setProjects(nextProjects);
      setSprints(nextSprints);
      setFields(nextFields);
    });
    setLoading(false);
  }, [run]);

  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

  const active = (projects ?? []).filter((project) => !project.archivedAt);
  const project =
    projects?.find((item) => item.id === params.get("project")) ??
    active.find((item) => item.starred) ??
    active[0] ??
    null;

  function setParam(key: string, value: string) {
    setParams(
      (current) => {
        current.set(key, value);
        return current;
      },
      { replace: true },
    );
  }

  return {
    /** Until the first answer, good or bad. */
    loading,
    projects: projects ?? [],
    activeProjects: active,
    project,
    sprints: sprints.filter((sprint) => sprint.projectId === project?.id),
    allSprints: sprints,
    fields: fields.filter((field) => field.projectId === project?.id),
    reload,
    view: params.get("view") ?? "board",
    selectProject: (id: string) => setParam("project", id),
    setView: (view: string) => setParam("view", view),
  };
}
export type Workspace = ReturnType<typeof useWorkspace>;
