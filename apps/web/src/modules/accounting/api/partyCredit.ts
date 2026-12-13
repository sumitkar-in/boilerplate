import { apiFetch } from "../../../core/api-client";

export type PartyCredit = {
  partyId: string;
  creditLimitMinor: string | null;
  currency: string | null;
  creditDays: number | null;
};
export type PartyCreditInput = {
  creditLimitMinor?: string | null;
  creditDays?: number | null;
};

export const getPartyCredit = (id: string) =>
  apiFetch<PartyCredit>(`/accounting/parties/${id}/credit`);
export const putPartyCredit = (id: string, body: PartyCreditInput) =>
  apiFetch<PartyCredit>(`/accounting/parties/${id}/credit`, {
    method: "PUT",
    body,
  });
