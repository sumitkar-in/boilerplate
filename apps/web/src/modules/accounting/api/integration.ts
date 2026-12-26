import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListResult } from "./index";

export type IntegrationStatus = {
  baseCurrency: string | null;
  unposted: { status: string; n: number }[];
  sources: { module: string; missing: string[] }[];
  missingVoucherKinds: string[];
  missingSystemLedgers: string[];
  failedEvents: Array<{
    id: string;
    eventType: string;
    status: string;
    attempts: number;
    createdAt: string;
  }>;
};
export type AuditRow = {
  id: string;
  createdAt: string;
  userEmail: string | null;
  action: string;
  outcome: string;
  metadata: Record<string, unknown> | null;
};

export const getIntegration = () =>
  apiFetch<IntegrationStatus>("/accounting/integration");
export const retryEvent = (id: string) =>
  apiFetch(`/accounting/integration/events/${id}/retry`, { method: "POST" });
export const listAccountingAudit = (q: {
  limit: number;
  offset: number;
  search?: string;
}) => apiFetch<ListResult<AuditRow>>(`/accounting/audit${buildQueryString(q)}`);
