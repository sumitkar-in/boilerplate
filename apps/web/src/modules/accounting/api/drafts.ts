import type {
  AttachmentSubject,
  ApprovalKind,
  DraftKind,
  VoucherDraftStatus,
} from "@boilerplate/contracts";
import { buildQueryString } from "@boilerplate/ui-common";
import { apiDownload, apiFetch } from "../../../core/api-client";
import type { ListResult } from "../api";
import type { VoucherInput } from "./vouchers";

export type DraftInput = Omit<VoucherInput, "idempotencyKey">;
export type VoucherDraft = {
  id: string;
  kind: DraftKind;
  status: VoucherDraftStatus;
  voucherDate: string;
  currency: string;
  totalMinor: string;
  payload: DraftInput & { document?: {
      type:
        | "note"
        | "write_off"
        | "expense"
        | "income"
        | "sales"
        | "purchase"
        | "reversal";
    } };
  approvalRequestId: string | null;
  voucherId: string | null;
  failureReason: string | null;
  isMine: boolean;
  canDecide: boolean;
  updatedAt: string;
  about?: {
    number?: string;
    party?: string;
    ledger?: string;
    reason?: string;
    items: Array<{ itemNo?: number; amountMinor: string }>;
  };
  needsApproval?: boolean;
  history?: Array<{ action: string; note: string | null; createdAt: string }>;
};

const BASE = "/accounting/voucher-drafts";

export const listDrafts = (q: {
  filters?: string;
  limit: number;
  offset: number;
}) =>
  apiFetch<ListResult<VoucherDraft>>(`${BASE}${buildQueryString(q)}`);
export const bulkDrafts = (action: string, ids: string[]) =>
  apiFetch<{ results: Array<{ id: string; ok: boolean; message?: string }> }>(
    `${BASE}/bulk`,
    { method: "POST", body: { action, ids } },
  );
export const getDraft = (id: string) =>
  apiFetch<VoucherDraft>(`${BASE}/${id}`);
export const saveDraft = (id: string | null, body: DraftInput) =>
  apiFetch<VoucherDraft>(id ? `${BASE}/${id}` : BASE, {
    method: id ? "PUT" : "POST",
    body,
  });
export const draftAction = (id: string, action: "submit" | "post" | "cancel") =>
  apiFetch<VoucherDraft>(`${BASE}/${id}/${action}`, { method: "POST" });
export const decideRequest = (
  requestId: string,
  decision: "approve" | "reject",
  note: string,
) =>
  apiFetch(`/approvals/requests/${requestId}/${decision}`, {
    method: "POST",
    body: note.trim() ? { note: note.trim() } : {},
  });

export type DraftApproval = {
  kinds: ApprovalKind[];
  pending: {
    requestId: string;
    kinds: ApprovalKind[];
    canDecide: boolean;
  } | null;
};
const APPROVAL = "/accounting/settings/draft-approval";
export const getDraftApproval = () => apiFetch<DraftApproval>(APPROVAL);
export const setDraftApproval = (kinds: ApprovalKind[]) =>
  apiFetch<DraftApproval>(APPROVAL, { method: "PUT", body: { kinds } });

export type Attachment = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  subjectType: AttachmentSubject;
};
const FILES = "/accounting/attachments";
export const listAttachments = (
  subjectType: AttachmentSubject,
  subjectId: string,
) =>
  apiFetch<Attachment[]>(
    `${FILES}${buildQueryString({ subjectType, subjectId })}`,
  );
export const addAttachment = (
  subjectType: AttachmentSubject,
  subjectId: string,
  file: File,
) => {
  const body = new FormData();
  body.append("file", file);
  return apiFetch<Attachment>(
    `${FILES}${buildQueryString({ subjectType, subjectId })}`,
    { method: "POST", body },
  );
};
export const removeAttachment = (id: string) =>
  apiFetch(`${FILES}/${id}`, { method: "DELETE" });
export const fetchAttachment = (id: string) =>
  apiDownload(`${FILES}/${id}/download`);

export const getAccountingSettings = () =>
  apiFetch<{ backdateDays: number | null }>("/accounting/settings");
export const setBackdating = (days: number | null) =>
  apiFetch("/accounting/settings/backdating", {
    method: "PUT",
    body: { days },
  });
