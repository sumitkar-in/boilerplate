import { apiFetch } from "../../../core/api-client";

export type UpiIntent = { uri: string; qr: string; reference: string };

export const upiIntent = (modeId: string, amountMinor: string) =>
  apiFetch<UpiIntent>("/retail/payments/upi-intent", {
    method: "POST",
    body: { modeId, amountMinor },
  });
