import { createContext, useCallback, useContext } from "react";
import type { TaskProject } from "../api/types";

export const ProjectsContext = createContext<TaskProject[]>([]);

/** Whether the signed-in person may edit, or manage, a project, so nothing is offered that the server would refuse. */
export function useMayChange() {
  const projects = useContext(ProjectsContext);
  return useCallback(
    (projectId: string, need: "edit" | "manage" = "edit") => {
      const access = projects.find((p) => p.id === projectId)?.access;
      return access === "manage" || access === need;
    },
    [projects],
  );
}
