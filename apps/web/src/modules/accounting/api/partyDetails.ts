import { apiFetch } from "../../../core/api-client";

export type PartyDetails = {
  partyId: string;
  registrationType: string | null;
  contactPerson: string | null;
  address: string | null;
  city: string | null;
  postalCode: string | null;
  msmeClass: string | null;
  agreedCreditDays: number | null;
};
export type PartyDetailsInput = Partial<Omit<PartyDetails, "partyId">>;

export const getPartyDetails = (id: string) =>
  apiFetch<PartyDetails>(`/accounting/parties/${id}/details`);
export const putPartyDetails = (id: string, body: PartyDetailsInput) =>
  apiFetch<PartyDetails>(`/accounting/parties/${id}/details`, {
    method: "PUT",
    body,
  });
