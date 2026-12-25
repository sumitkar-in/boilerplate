import { buildQueryString } from "@boilerplate/ui-common";
import { apiFetch } from "../../../core/api-client";
import type { ListParams, ListResult } from "./index";

export type TaxKind = "goods" | "service";
export type RateClass =
  "standard" | "reduced" | "zero" | "exempt" | "out-of-scope" | "special";
export type Scope = "always" | "within" | "between";
export type TaxCode = {
  id: string;
  code: string;
  name: string;
  kind: TaxKind;
  rateClass: RateClass;
  isActive: boolean;
};
export type TaxCodeInput = Partial<
  Pick<TaxCode, "code" | "name" | "kind" | "rateClass" | "isActive">
>;
export type TaxRate = {
  id: string;
  taxCodeId: string;
  component: string;
  label: string;
  scope: Scope;
  rateBp: number;
  effectiveFrom: string;
  verified: boolean;
};
export type TaxRateInput = Omit<TaxRate, "id" | "verified">;
export type RoundingMode =
  "HALF_UP" | "HALF_EVEN" | "HALF_DOWN" | "UP" | "DOWN" | "CEILING" | "FLOOR";
export type TaxSettings = {
  country: string | null;
  jurisdictionCode: string | null;
  scheme: "regular" | "simplified" | "group" | null;
  priceInclusiveDefault: boolean | null;
  roundingMode: RoundingMode | null;
  effectiveRoundingMode: RoundingMode;
  lutNumber: string | null;
  lutValidFrom: string | null;
  lutValidTo: string | null;
};
export type TaxSettingsInput = {
  lutNumber?: string;
  lutValidFrom?: string;
  lutValidTo?: string;
  country?: string;
  jurisdictionCode?: string;
  scheme?: "regular" | "simplified" | "group";
  priceInclusiveDefault?: boolean;
  roundingMode?: RoundingMode;
};
export type CreditRule = {
  rateClass: RateClass;
  treatment: "recoverable" | "blocked";
};
export type LedgerMapEntry = {
  direction: "output" | "input";
  component: string;
  treatment: "payable" | "recoverable" | "blocked";
  ledgerId: string;
};
export type PresetResult = {
  codes: number;
  rates: number;
  ledgers: number;
  ledgersSkipped: number;
  verified: boolean;
};

export const listTaxCodes = (p: ListParams) =>
  apiFetch<ListResult<TaxCode>>(`/accounting/tax-codes${buildQueryString(p)}`);
export const createTaxCode = (b: TaxCodeInput) =>
  apiFetch<TaxCode>("/accounting/tax-codes", { method: "POST", body: b });
export const updateTaxCode = (id: string, b: TaxCodeInput) =>
  apiFetch<TaxCode>(`/accounting/tax-codes/${id}`, {
    method: "PATCH",
    body: b,
  });
export const listTaxRates = (taxCodeId: string) =>
  apiFetch<TaxRate[]>(
    `/accounting/tax-rates?taxCodeId=${encodeURIComponent(taxCodeId)}`,
  );
export const createTaxRate = (b: TaxRateInput) =>
  apiFetch<TaxRate>("/accounting/tax-rates", { method: "POST", body: b });
export type TaxCountry = { code: string; name: string; verified: boolean };
export type Region = {
  code: string;
  name: string;
  abbreviation: string;
  aliases: string[];
};
export type RegionList = {
  country: string;
  countryName: string;
  regionLabel: string;
  verified: boolean;
  regions: Region[];
  taxId?: { name: string; pattern: string };
};
export const getTaxCountries = () =>
  apiFetch<TaxCountry[]>("/accounting/tax/countries");
export const getRegions = (country: string) =>
  apiFetch<RegionList>(`/accounting/tax/jurisdictions?country=${country}`);
export const getTaxSettings = () =>
  apiFetch<TaxSettings>("/accounting/tax/settings");
export const putTaxSettings = (b: TaxSettingsInput) =>
  apiFetch<TaxSettings>("/accounting/tax/settings", { method: "PUT", body: b });
export const getCreditRules = () =>
  apiFetch<{ rules: CreditRule[] }>("/accounting/tax/credit-rules");
export const putCreditRules = (rules: CreditRule[]) =>
  apiFetch<{ rules: CreditRule[] }>("/accounting/tax/credit-rules", {
    method: "PUT",
    body: { rules },
  });
export const getLedgerMap = () =>
  apiFetch<{ entries: LedgerMapEntry[] }>("/accounting/tax/ledger-map");
export const putLedgerMap = (entries: LedgerMapEntry[]) =>
  apiFetch<{ entries: LedgerMapEntry[] }>("/accounting/tax/ledger-map", {
    method: "PUT",
    body: { entries },
  });
export type SupplyType = "regular" | "sez" | "overseas";
export type PartyTaxProfile = {
  jurisdictionCode: string | null;
  isConsumer: boolean;
  supplyType: SupplyType;
};
export const getPartyTaxProfile = (partyId: string) =>
  apiFetch<PartyTaxProfile>(`/accounting/parties/${partyId}/tax-profile`);
export const putPartyTaxProfile = (
  partyId: string,
  b: { jurisdictionCode?: string; supplyType?: SupplyType },
) =>
  apiFetch<PartyTaxProfile>(`/accounting/parties/${partyId}/tax-profile`, {
    method: "PUT",
    body: b,
  });
export const installTaxPreset = () =>
  apiFetch<PresetResult>("/accounting/tax/presets/install", { method: "POST" });

export type TaxPreviewBody = {
  taxCodeId: string;
  date: string;
  partyId?: string;
  customerJurisdiction?: string;
  currency?: string;
  priceInclusive?: boolean;
  branchId?: string;
  lines: Array<{ amountMinor: string }>;
};
export type TaxPreview = {
  supply: "within" | "between";
  rates: Array<{ component: string; label: string }>;
  lines: Array<{
    baseMinor: string;
    taxMinor: string;
    components: Array<{
      component: string;
      rateBp: number;
      amountMinor: string;
    }>;
  }>;
};
export const previewTax = (body: TaxPreviewBody) =>
  apiFetch<TaxPreview>("/accounting/tax/preview", { method: "POST", body });
