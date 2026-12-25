import { apiFetch } from "../../../core/api-client";

export type HrQualification = {
  id: string;
  qualification: string;
  institution: string;
  completedYear: number | null;
  grade: string | null;
};
export type HrExperience = {
  id: string;
  employer: string;
  title: string;
  fromDate: string;
  toDate: string | null;
  summary: string | null;
};
export type HrNote = { id: string; note: string; createdAt: string };
export type BackgroundKind = "qualifications" | "experience" | "notes";

const base = (employeeId: string) => `/people/profiles/${employeeId}`;

export const getBackground = (employeeId: string) =>
  apiFetch<{
    qualifications: HrQualification[];
    experience: HrExperience[];
  }>(`${base(employeeId)}/background`);
export const getNotes = (employeeId: string) =>
  apiFetch<HrNote[]>(`${base(employeeId)}/notes`);
export const addBackground = (
  employeeId: string,
  kind: BackgroundKind,
  body: object,
) => apiFetch(`${base(employeeId)}/${kind}`, { method: "POST", body });
export const removeBackground = (
  employeeId: string,
  kind: BackgroundKind,
  id: string,
) => apiFetch(`${base(employeeId)}/${kind}/${id}`, { method: "DELETE" });
