import { apiDownload, apiFetch } from "../../../core/api-client";
import { waitForPartyJob } from "./partiesCsv";

export type ExportFormat = "csv" | "xlsx" | "pdf";

/** Saves a blob under a name, the way every download in this module does. */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}

/** Queues an export on the worker, waits for it and downloads the file. */
export async function exportFile(
  resource: string,
  format: ExportFormat,
  query: object,
) {
  // An empty filter means "not set", which the server's validation would reject.
  const set = Object.fromEntries(
    Object.entries(query).filter(([, v]) => v !== "" && v !== undefined),
  );
  const { jobId } = await apiFetch<{ jobId: string }>(
    "/accounting/csv/export",
    { method: "POST", body: { resource, format, query: set } },
  );
  await waitForPartyJob(jobId);
  saveBlob(
    await apiDownload(`/accounting/csv/jobs/${jobId}/download`),
    `${resource}.${format}`,
  );
}

/** Imports a CSV or Excel file of one master list; returns the job id. */
export async function startImport(resource: string, file: File) {
  if (!file.name.toLowerCase().endsWith(".xlsx"))
    return apiFetch<{ jobId: string }>("/accounting/csv/import", {
      method: "POST",
      body: { resource, csv: await file.text() },
    });
  const body = new FormData();
  body.append("file", file);
  return apiFetch<{ jobId: string }>(
    `/accounting/csv/import-file?resource=${encodeURIComponent(resource)}`,
    { method: "POST", body },
  );
}
