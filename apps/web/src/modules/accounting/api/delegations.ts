import { apiFetch } from "../../../core/api-client";

export type Delegation = {
  id: string;
  fromEmail?: string;
  toEmail?: string;
  startsAt: string;
  endsAt: string;
  revokedAt: string | null;
  mine: boolean;
};

const base = "/approvals/delegations";
export const listDelegations = () => apiFetch<Delegation[]>(base);
export const createDelegation = (body: {
  toEmail: string;
  startsAt: string;
  endsAt: string;
}) => apiFetch<Delegation>(base, { method: "POST", body });
export const revokeDelegation = (id: string) =>
  apiFetch(`${base}/${id}`, { method: "DELETE" });
