import { apiFetch } from "../../../core/api-client";
import type { Nature } from "./index";

export type PartyControl = {
  kind: "receivable" | "payable";
  controlGroupId: string;
  codeTemplate: string;
};
export type SettingsMaps = {
  partyControl: PartyControl[];
  systemLedgers: Array<{ role: string; ledgerId: string }>;
  /** The nature each system role needs, and the nature of each party control group. */
  roleNatures: Record<string, Nature>;
  partyNatures: Record<string, Nature>;
};
export type AccountingSettings = {
  baseCurrency: string | null;
  ageingEdges: number[] | null;
  defaultAgeingEdges: number[];
};

export const getSettingsMaps = () =>
  apiFetch<SettingsMaps>("/accounting/settings/maps");
export const getSettings = () =>
  apiFetch<AccountingSettings>("/accounting/settings");
export const putSystemLedgers = (
  entries: Array<{ role: string; ledgerId: string }>,
) =>
  apiFetch<SettingsMaps>("/accounting/settings/system-ledgers", {
    method: "PUT",
    body: { entries },
  });
export const putPartyControl = (entries: PartyControl[]) =>
  apiFetch<SettingsMaps>("/accounting/settings/party-control", {
    method: "PUT",
    body: { entries },
  });
export const putAgeingEdges = (edges: number[] | null) =>
  apiFetch<AccountingSettings>("/accounting/settings/ageing-edges", {
    method: "PUT",
    body: { edges },
  });
