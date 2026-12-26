import type {
  GoalKind,
  GoalStatus,
  ListResponse,
} from "@boilerplate/contracts";
import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export type Goal = {
  id: string;
  employeeId: string;
  employeeName: string;
  kind: GoalKind;
  title: string;
  parentId: string | null;
  unit: string;
  targetValue: number;
  currentValue: number;
  weight: number;
  dueOn: string | null;
  status: GoalStatus;
  progress: number;
  /** Absent where the viewer may always change it. */
  canEdit?: boolean;
};
/** Whose goals a screen is showing. HR goes through its own routes. */
export type GoalView = "mine" | "team" | "all";

const root = (view: GoalView) =>
  view === "all" ? "/performance" : "/performance/me";

export const listGoals = (view: "mine" | "team") =>
  apiFetch<Goal[]>(
    `/performance/me/${view === "mine" ? "goals" : "team-goals"}`,
  );
export const pageGoals = (q: ServerTableQuery) =>
  apiFetch<ListResponse<Goal>>(`/performance/goals${buildQueryString(q)}`);
export const addGoal = (view: GoalView, body: object) =>
  apiFetch(
    view === "team" ? "/performance/me/team-goals" : `${root(view)}/goals`,
    { method: "POST", body },
  );
export const changeGoal = (view: GoalView, id: string, body: object) =>
  apiFetch(`${root(view)}/goals/${id}`, { method: "PUT", body });
export const recordProgress = (view: GoalView, id: string, body: object) =>
  apiFetch(`${root(view)}/goals/${id}/progress`, { method: "POST", body });
