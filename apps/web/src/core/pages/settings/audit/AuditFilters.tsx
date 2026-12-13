import { useTranslation } from "react-i18next";
import { Input, Select } from "@boilerplate/ui-common";
import type { AuditFilter } from "./auditApi";

/** The filter row of the audit trail: day range, outcome and text. */
export function AuditFilters({
  value,
  onChange,
}: {
  value: AuditFilter;
  onChange: (next: AuditFilter) => void;
}) {
  const { t } = useTranslation();
  const set = (patch: AuditFilter) => onChange({ ...value, ...patch });
  return (
    <div className="tenant-settings-form-grid mb-4">
      <Input
        label={t("tenantSettings.audit.from")}
        type="date"
        value={value.from ?? ""}
        onChange={(e) => set({ from: e.target.value })}
      />
      <Input
        label={t("tenantSettings.audit.to")}
        type="date"
        value={value.to ?? ""}
        onChange={(e) => set({ to: e.target.value })}
      />
      <Select
        label={t("tenantSettings.audit.outcome")}
        value={value.outcome ?? ""}
        options={[
          { value: "", label: t("tenantSettings.audit.any") },
          { value: "success", label: t("tenantSettings.audit.success") },
          { value: "error", label: t("tenantSettings.audit.error") },
        ]}
        onChange={(e) => set({ outcome: e.target.value })}
      />
      <Input
        label={t("tenantSettings.audit.search")}
        value={value.search ?? ""}
        placeholder={t("tenantSettings.audit.searchHint")}
        onChange={(e) => set({ search: e.target.value })}
      />
    </div>
  );
}
