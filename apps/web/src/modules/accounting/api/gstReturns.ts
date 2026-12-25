import { buildQueryString } from "@boilerplate/ui-common";
import { apiDownload, apiFetch } from "../../../core/api-client";
import { waitForPartyJob } from "./partiesCsv";

export const GST_REPORTS = [
  "gstr1",
  "gstr3b",
  "sales-register",
  "purchase-register",
] as const;
export type GstReport = (typeof GST_REPORTS)[number];
export type GstPeriod = { from: string; to: string; gstin?: string };
export type GstReportPage = {
  gstin: string;
  gstins: string[];
  currency: string;
  columns: string[];
  excluded: number;
  rows: Array<Record<string, string | number | null>>;
  total: number;
};

export const getGstReport = (
  report: GstReport,
  period: GstPeriod,
  limit: number,
  offset: number,
) =>
  apiFetch<GstReportPage>(
    `/accounting/tax/returns${buildQueryString({ report, ...period, limit, offset })}`,
  );

/** The export runs in the worker; this waits for the file and returns it. */
export async function exportGstReport(report: GstReport, period: GstPeriod) {
  const { jobId } = await apiFetch<{ jobId: string }>(
    "/accounting/csv/export",
    { method: "POST", body: { resource: `gst-${report}`, query: period } },
  );
  await waitForPartyJob(jobId);
  return apiDownload(`/accounting/csv/jobs/${jobId}/download`);
}
