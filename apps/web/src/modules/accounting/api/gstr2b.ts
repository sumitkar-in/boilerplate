import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import { waitForPartyJob } from "./partiesCsv";

export type Gstr2bStatus = "matched" | "mismatched" | "only_books" | "only_2b";
type Side = { date: string; taxable: string; tax: string } | null;
export type Gstr2bRow = {
  status: Gstr2bStatus;
  differences: string[];
  supplierGstin: string;
  documentType: string;
  documentNo: string;
  books: Side;
  statement: Side;
  itcAvailable: boolean | null;
};
export type Gstr2bReport = {
  gstin: string;
  currency: string;
  imported: number;
  counts: Record<Gstr2bStatus, number>;
  total: number;
  rows: Gstr2bRow[];
};

export const getGstr2b = (q: {
  period: string;
  status?: string;
  limit: number;
  offset: number;
}) => apiFetch<Gstr2bReport>(`/accounting/gstr-2b${buildQueryString(q)}`);

export async function importGstr2b(
  period: string,
  file: { csv: string } | { xlsx: string },
) {
  const { jobId } = await apiFetch<{ jobId: string }>(
    "/accounting/gstr-2b/import",
    { method: "POST", body: { period, ...file } },
  );
  await waitForPartyJob(jobId);
}
