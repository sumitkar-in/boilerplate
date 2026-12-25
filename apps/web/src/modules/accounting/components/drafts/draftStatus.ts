import type { VoucherDraftStatus } from "@boilerplate/contracts";
import type { StatusTone } from "@boilerplate/ui-common";

export const DRAFT_TONE: Record<VoucherDraftStatus, StatusTone> = {
  draft: "neutral",
  submitted: "warning",
  rejected: "danger",
  failed: "danger",
  posted: "success",
  cancelled: "neutral",
};

export const isEditable = (status: VoucherDraftStatus) =>
  status === "draft" || status === "rejected" || status === "failed";
