import { apiDownload, apiFetch } from "../../../core/api-client";
import { waitForPartyJob } from "./partiesCsv";

/** The file is built in the worker; this waits for it and returns it. */
export async function exportForTally(from: string, to: string) {
  const { jobId } = await apiFetch<{ jobId: string }>(
    "/accounting/csv/export",
    { method: "POST", body: { resource: "tally", query: { from, to } } },
  );
  await waitForPartyJob(jobId);
  return apiDownload(`/accounting/csv/jobs/${jobId}/download`);
}
