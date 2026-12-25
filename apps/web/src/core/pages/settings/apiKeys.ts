import { apiFetch } from "../../api-client";

export type ApiKey = {
  id: string;
  name: string;
  prefix: string;
  permissions: string[];
  createdBy: string;
  createdAt: string;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
};
export type NewApiKey = {
  name: string;
  permissions: string[];
  expiresAt?: string;
};

export const listApiKeys = () => apiFetch<ApiKey[]>("/api-keys");
export const createApiKey = (body: NewApiKey) =>
  apiFetch<{ id: string; key: string }>("/api-keys", {
    method: "POST",
    body: JSON.stringify(body),
  });
export const revokeApiKey = (id: string) =>
  apiFetch(`/api-keys/${id}`, { method: "DELETE" });
