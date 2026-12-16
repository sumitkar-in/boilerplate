import { useTranslation } from "react-i18next";
import { Input, SearchableSelect } from "@boilerplate/ui-common";
import type { FieldsProps } from "./fieldTypes";
import { GST_STATE_OPTIONS } from "./gstStates";

export function ContactFields({ draft, set, disabled }: FieldsProps) {
  const { t } = useTranslation();
  const field = (
    key: "address" | "city" | "pinCode" | "phone" | "email",
    max: number,
    type = "text",
  ) => (
    <Input
      label={t(`tenantSettings.company.${key}`)}
      type={type}
      value={draft[key]}
      maxLength={max}
      inputMode={key === "pinCode" ? "numeric" : undefined}
      disabled={disabled}
      onChange={(e) => set(key, e.target.value)}
    />
  );
  return (
    <div className="tenant-settings-form-grid">
      {field("address", 2000)}
      {field("city", 120)}
      <SearchableSelect
        label={t("tenantSettings.company.gstStateCode")}
        value={draft.gstStateCode}
        options={[...GST_STATE_OPTIONS]}
        disabled={disabled}
        onValueChange={(v) => set("gstStateCode", v)}
      />
      {field("pinCode", 6)}
      {field("phone", 32, "tel")}
      {field("email", 255, "email")}
    </div>
  );
}
