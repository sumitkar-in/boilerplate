import { apiDownload, apiFetch } from "../../../core/api-client";

export type PartyCsvJob = { state: string; error?: string; result?: unknown };
export type PartyCsvSummary = {
  created: number;
  existing: number;
  skipped: number;
  errors: { line: number; message: string }[];
};
export type PartyCsvQuery = {
  search?: string;
  filters?: string;
  registrationType?: string;
};

export const startPartiesExport = (query: PartyCsvQuery) =>
  apiFetch<{ jobId: string }>("/accounting/csv/export", {
    method: "POST",
    body: { resource: "parties", query },
  });
export const startPartiesImport = (csv: string) =>
  apiFetch<{ jobId: string }>("/accounting/csv/import", {
    method: "POST",
    body: { resource: "parties", csv },
  });
export const downloadPartiesCsv = (jobId: string) =>
  apiDownload(`/accounting/csv/jobs/${jobId}/download`);

const POLL_MS = 1000;
const WAIT_MS = 120_000;

/** Polls a CSV job until it settles; throws on failure or timeout. */
export async function waitForPartyJob(jobId: string): Promise<PartyCsvJob> {
  const deadline = Date.now() + WAIT_MS;
  for (;;) {
    const job = await apiFetch<PartyCsvJob>(`/accounting/csv/jobs/${jobId}`);
    if (job.state === "completed") return job;
    if (job.state === "failed") throw new Error(job.error ?? "Job failed");
    if (Date.now() > deadline) throw new Error("Timed out waiting for the job");
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}
