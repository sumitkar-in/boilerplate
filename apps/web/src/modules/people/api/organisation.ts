import {
  buildQueryString,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListResult } from "./people";

export type HrTeam = {
  id: string;
  name: string;
  leadEmployeeId: string | null;
  leadName: string | null;
  isActive: boolean;
};
export type HrTeamMember = {
  id: string;
  employeeId: string;
  name: string;
  fromDate: string;
  toDate: string | null;
};
export type OrgChartRow = {
  id: string;
  name: string;
  depth: number;
  designation: string | null;
};
export type Count = { id: string; count: number };
export const HEADCOUNT_GROUPS = [
  "companyId",
  "branchId",
  "departmentId",
  "designationId",
  "gradeId",
  "jobRoleId",
  "businessUnitId",
  "costCentreId",
  "type",
  "workTime",
] as const;
export type HeadcountGroup = (typeof HEADCOUNT_GROUPS)[number];
export type Headcount = Record<HeadcountGroup, Count[]> & {
  total: number;
  monthly: Array<{ month: string; count: number }>;
};

export const getOrgChart = () => apiFetch<OrgChartRow[]>("/people/org-chart");
export const getHeadcount = () => apiFetch<Headcount>("/people/headcount");
export const listTeams = (q: ServerTableQuery) =>
  apiFetch<ListResult<HrTeam>>(`/people/teams${buildQueryString(q)}`);
export const saveTeam = (id: string | null, body: object) =>
  apiFetch<HrTeam>(id ? `/people/teams/${id}` : "/people/teams", {
    method: id ? "PATCH" : "POST",
    body,
  });
export const getTeamMembers = (id: string) =>
  apiFetch<HrTeamMember[]>(`/people/teams/${id}/members`);
export const addTeamMember = (id: string, body: object) =>
  apiFetch(`/people/teams/${id}/members`, { method: "POST", body });
export const endTeamMember = (id: string, memberId: string, toDate: string) =>
  apiFetch(`/people/teams/${id}/members/${memberId}/end`, {
    method: "POST",
    body: { toDate },
  });
