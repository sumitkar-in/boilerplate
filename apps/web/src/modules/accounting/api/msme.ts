import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListResult } from "./index";

export type MsmeDue = {
  id: string;
  partyName: string;
  msmeClass: string;
  billNo: string;
  billDate: string;
  payBy: string;
  daysLate: number;
  currency: string;
  outstandingMinor: string;
};
export type MsmeQuery = {
  asOf?: string;
  late?: string;
  limit: number;
  offset: number;
};
export const listMsmeDues = (q: MsmeQuery) =>
  apiFetch<ListResult<MsmeDue> & { lateMinor: string }>(
    `/accounting/bills/msme-dues${buildQueryString(q)}`,
  );
