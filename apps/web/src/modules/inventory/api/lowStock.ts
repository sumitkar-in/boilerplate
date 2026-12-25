import { apiFetch } from "../../../core/api-client";

export type LowStockSettings = { enabled: boolean; recipients: string[] };

export const getLowStockSettings = () =>
  apiFetch<LowStockSettings>("/inventory/low-stock-alerts");
export const setLowStockSettings = (body: LowStockSettings) =>
  apiFetch<LowStockSettings>("/inventory/low-stock-alerts", {
    method: "PUT",
    body,
  });
