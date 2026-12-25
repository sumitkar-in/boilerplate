import { apiFetch } from "../../api-client";

export type Webhook = {
  id: string;
  url: string;
  events: string[];
  enabled: boolean;
  failures: number;
};
export type Delivery = {
  id: string;
  eventType: string;
  status: "pending" | "delivered" | "failed";
  attempts: number;
  lastError: string | null;
  createdAt: string;
};

const BASE = "/notifications/webhooks";

export const listWebhooks = () => apiFetch<Webhook[]>(BASE);
export const createWebhook = (body: { url: string; events: string[] }) =>
  apiFetch<{ id: string; secret: string }>(BASE, {
    method: "POST",
    body: JSON.stringify(body),
  });
export const setWebhookEnabled = (id: string, enabled: boolean) =>
  apiFetch(`${BASE}/${id}`, {
    method: "PATCH",
    body: JSON.stringify({ enabled }),
  });
export const removeWebhook = (id: string) =>
  apiFetch(`${BASE}/${id}`, { method: "DELETE" });
export const listDeliveries = (id: string) =>
  apiFetch<Delivery[]>(`${BASE}/${id}/deliveries`);
export const resendDelivery = (id: string) =>
  apiFetch(`${BASE}/deliveries/${id}/resend`, { method: "POST" });
