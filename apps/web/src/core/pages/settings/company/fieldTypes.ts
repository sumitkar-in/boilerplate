import type { CompanyDraft } from "./companyApi";

/** What each group of fields gets: the draft, a way to change one field, and whether editing is allowed. */
export type FieldsProps = {
  draft: CompanyDraft;
  set: <K extends keyof CompanyDraft>(key: K, value: CompanyDraft[K]) => void;
  disabled: boolean;
};
