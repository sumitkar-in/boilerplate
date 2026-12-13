import { useTranslation } from "react-i18next";
import { BOOKS_TYPES, COMPANY_TYPES } from "@boilerplate/contracts";
import { Checkbox, Input, Select } from "@boilerplate/ui-common";
import type { FieldsProps } from "./fieldTypes";

/** Company name and logo are branding; the rest of the basic information lives here. */
export function BasicFields({ draft, set, disabled }: FieldsProps) {
  const { t } = useTranslation();
  const type = (v: string) => t(`tenantSettings.company.types.${v}`);
  return (
    <div className="tenant-settings-form-grid">
      <Input
        label={t("tenantSettings.company.code")}
        value={draft.companyCode}
        maxLength={32}
        disabled={disabled}
        onChange={(e) => set("companyCode", e.target.value)}
      />
      <Select
        label={t("tenantSettings.company.type")}
        value={draft.companyType}
        disabled={disabled}
        options={[
          { value: "", label: "" },
          ...COMPANY_TYPES.map((v) => ({ value: v, label: type(v) })),
        ]}
        onChange={(e) => set("companyType", e.target.value)}
      />
      <Select
        label={t("tenantSettings.company.booksType")}
        value={draft.booksType}
        disabled={disabled}
        options={BOOKS_TYPES.map((v) => ({
          value: v,
          label: t(`tenantSettings.company.books.${v}`),
        }))}
        onChange={(e) => set("booksType", e.target.value)}
      />
      <Input
        label={t("tenantSettings.company.formationDate")}
        type="date"
        value={draft.formationDate}
        disabled={disabled}
        onChange={(e) => set("formationDate", e.target.value)}
      />
      <Checkbox
        label={t("tenantSettings.company.active")}
        checked={draft.isActive}
        disabled={disabled}
        onChange={(e) => set("isActive", e.target.checked)}
      />
      <Checkbox
        label={t("tenantSettings.company.branchAccounting")}
        checked={draft.branchAccounting}
        disabled={disabled}
        onChange={(e) => set("branchAccounting", e.target.checked)}
      />
    </div>
  );
}
