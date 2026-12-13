import type { BooksType, CompanyType } from "@boilerplate/contracts";
import { apiFetch } from "../../../api-client";

/** The company profile as the server stores it; text fields are empty strings on the screen. */
export type CompanyProfile = {
  companyCode: string | null;
  companyType: CompanyType | null;
  booksType: BooksType;
  formationDate: string | null;
  isActive: boolean;
  branchAccounting: boolean;
  address: string | null;
  city: string | null;
  gstStateCode: string | null;
  pinCode: string | null;
  phone: string | null;
  email: string | null;
  panNumber: string | null;
  cinApplicable: boolean;
  cinNumber: string | null;
  tdsApplicable: boolean;
  tdsNumber: string | null;
  udyamRegistered: boolean;
  udyamNumber: string | null;
  startupIndiaRegistered: boolean;
  startupIndiaNumber: string | null;
  gstRegistered: boolean;
  gstNumber: string | null;
  gstRegistrationDate: string | null;
};

export type CompanyDraft = {
  [K in keyof CompanyProfile]: CompanyProfile[K] extends boolean
    ? boolean
    : string;
};

const COMPANY_PROFILE_KEYS: (keyof CompanyProfile)[] = [
  "companyCode",
  "companyType",
  "booksType",
  "formationDate",
  "isActive",
  "branchAccounting",
  "address",
  "city",
  "gstStateCode",
  "pinCode",
  "phone",
  "email",
  "panNumber",
  "cinApplicable",
  "cinNumber",
  "tdsApplicable",
  "tdsNumber",
  "udyamRegistered",
  "udyamNumber",
  "startupIndiaRegistered",
  "startupIndiaNumber",
  "gstRegistered",
  "gstNumber",
  "gstRegistrationDate",
];

export const getCompany = () => apiFetch<CompanyProfile>("/org/company");
export const saveCompany = (draft: CompanyDraft) =>
  apiFetch<CompanyProfile>("/org/company", {
    method: "PUT",
    body: Object.fromEntries(
      COMPANY_PROFILE_KEYS.map((k) => {
        const v = draft[k];
        if (typeof v !== "string") return [k, v];
        const trimmed = v.trim();
        return [k, trimmed === "" ? null : trimmed];
      }),
    ),
  });

export const toDraft = (p: CompanyProfile): CompanyDraft =>
  Object.fromEntries(
    COMPANY_PROFILE_KEYS.map((k) => {
      const v = p[k];
      return [k, typeof v === "boolean" ? v : (v ?? "")];
    }),
  ) as CompanyDraft;
