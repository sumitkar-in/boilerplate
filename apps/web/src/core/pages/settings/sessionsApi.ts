import { apiFetch } from "../../api-client";

export type Session = {
  id: string;
  ip: string | null;
  userAgent: string | null;
  signedInAt: string;
  lastUsedAt: string;
  current: boolean;
  support: boolean;
};

export const listSessions = () => apiFetch<Session[]>("/auth/sessions");
export const endSession = (id: string) =>
  apiFetch(`/auth/sessions/${id}`, { method: "DELETE" });
export const endOtherSessions = () =>
  apiFetch("/auth/sessions/revoke-others", { method: "POST" });
