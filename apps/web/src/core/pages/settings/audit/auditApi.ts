import { buildQueryString } from "@boilerplate/ui-common";
import { apiDownload, apiFetch } from "../../../api-client";

export type AuditEntry = {
  id: string;
  seq: number;
  userEmail: string | null;
  action: string;
  entity: string | null;
  entityId: string | null;
  outcome: "success" | "error";
  metadata: Record<string, unknown> | null;
  hash: string | null;
  createdAt: string;
};
export type AuditFilter = {
  from?: string;
  to?: string;
  entity?: string;
  outcome?: string;
  search?: string;
};
export type AuditPage = { rows: AuditEntry[]; total: number };
export type AuditVerify = {
  valid: boolean;
  checked: number;
  brokenAtSeq: number | null;
};

const clean = (f: AuditFilter) =>
  Object.fromEntries(Object.entries(f).filter(([, v]) => v));

export const listAudit = (f: AuditFilter & { limit: number; offset: number }) =>
  apiFetch<AuditPage>(`/audit-trail${buildQueryString(clean(f))}`);
export const verifyAudit = () => apiFetch<AuditVerify>("/audit-trail/verify");
export const startAuditExport = (f: AuditFilter) =>
  apiFetch<{ jobId: string }>("/audit-trail/export", {
    method: "POST",
    body: clean(f),
  });

const POLL_MS = 1000;
const WAIT_MS = 120_000;

/** Waits for the export job, then downloads its file. */
export async function exportAudit(f: AuditFilter) {
  const { jobId } = await startAuditExport(f);
  const deadline = Date.now() + WAIT_MS;
  for (;;) {
    const job = await apiFetch<{ state: string; error: string | null }>(
      `/audit-trail/export/${jobId}`,
    );
    if (job.state === "completed") break;
    if (job.state === "failed") throw new Error(job.error ?? "Export failed");
    if (Date.now() > deadline)
      throw new Error("Timed out waiting for the export");
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  await apiDownload(`/audit-trail/export/${jobId}/download`);
}
