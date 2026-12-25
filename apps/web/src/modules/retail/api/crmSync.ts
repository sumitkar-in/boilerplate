import { apiFetch } from "../../../core/api-client";

export type CrmSync = {
  connected: boolean;
  isActive: boolean;
  lastRunAt: string | null;
  lastSent: number;
  lastError: string | null;
};

const BASE = "/retail/crm-sync";
export const getCrmSync = () => apiFetch<CrmSync>(BASE);
export const saveCrmSync = (body: { token?: string; isActive?: boolean }) =>
  apiFetch<CrmSync>(BASE, { method: "PUT", body });
export const runCrmSync = () => apiFetch(`${BASE}/run`, { method: "POST" });
