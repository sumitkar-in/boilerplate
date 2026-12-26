import { apiFetch } from "../../api-client";

export type ScimStatus = {
  token: {
    prefix: string;
    createdAt: string;
    lastUsedAt: string | null;
  } | null;
};
export const getScimToken = () => apiFetch<ScimStatus>("/tenants/scim-token");
export const issueScimToken = () =>
  apiFetch<{ token: string }>("/tenants/scim-token", { method: "POST" });
export const revokeScimToken = () =>
  apiFetch("/tenants/scim-token", { method: "DELETE" });
