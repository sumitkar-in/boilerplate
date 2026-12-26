import type { BatchStatus } from "../../api/paymentBatches";

export const BATCH_TONE: Record<
  BatchStatus,
  "neutral" | "info" | "success" | "warning"
> = {
  submitted: "warning",
  approved: "info",
  exported: "info",
  paid: "success",
  cancelled: "neutral",
};
