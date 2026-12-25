import { apiFetch } from "../../../core/api-client";

export type UpiIntent = { uri: string; qr: string; reference: string };

export const upiIntent = (
  modeId: string,
  amountMinor: string,
  branchId?: string,
) =>
  apiFetch<UpiIntent>("/retail/payments/upi-intent", {
    method: "POST",
    body: { modeId, amountMinor, ...(branchId && { branchId }) },
  });

export type GatewayAccount = {
  provider: string;
  isLive: boolean;
  keyId: string;
  merchantId: string | null;
  modeId: string;
  isActive: boolean;
};
export type Gateway = { providers: string[]; accounts: GatewayAccount[] };
export type PaymentLink = {
  id: string;
  reference: string;
  url: string | null;
  status: string;
  amountMinor: string;
  failure: string | null;
};
export type BillPayments = {
  billId: string;
  branchId?: string | null;
  dueMinor: string;
  currency: string;
  links: PaymentLink[];
};

export const getGateway = () => apiFetch<Gateway>("/retail/payments/gateway");
export const saveGateway = (body: {
  provider: string;
  isLive: boolean;
  keyId: string;
  secret?: string;
  merchantId?: string;
  modeId: string;
  isActive: boolean;
}) => apiFetch<Gateway>("/retail/payments/gateway", { method: "PUT", body });
export const billPayments = (billId: string) =>
  apiFetch<BillPayments>(`/retail/payments/bills/${billId}`);
export const createLink = (billId: string) =>
  apiFetch<PaymentLink>("/retail/payments/links", {
    method: "POST",
    body: { billId },
  });
export const linkAction = (id: string, action: "check" | "dismiss") =>
  apiFetch<PaymentLink>(`/retail/payments/links/${id}/${action}`, {
    method: "POST",
  });
