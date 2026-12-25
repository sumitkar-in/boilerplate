import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";

export type Login = { userId: string; email: string; fullName: string | null };

const link = (employeeId: string) => `/people/profiles/${employeeId}/user-link`;

export const getAccountLink = (employeeId: string) =>
  apiFetch<{ userId: string | null }>(link(employeeId));
export const setAccountLink = (employeeId: string, userId: string | null) =>
  apiFetch<unknown>(link(employeeId), { method: "PUT", body: { userId } });
export const searchLogins = (search: string) =>
  apiFetch<{ rows: Login[] }>(
    `/tenants/members${buildQueryString({ search, limit: 20 })}`,
  ).then((r) => r.rows);
