import { useTranslation } from "react-i18next";
import { Input } from "@boilerplate/ui-common";
import type { FieldsProps } from "./fieldTypes";

export function ContactFields({ draft, set, disabled }: FieldsProps) {
  const { t } = useTranslation();
  const field = (
    key: "address" | "city" | "gstStateCode" | "pinCode" | "phone" | "email",
    max: number,
    type = "text",
  ) => (
    <Input
      label={t(`tenantSettings.company.${key}`)}
      type={type}
      value={draft[key]}
      maxLength={max}
      placeholder={key === "gstStateCode" ? "29" : undefined}
      inputMode={
        key === "gstStateCode" || key === "pinCode" ? "numeric" : undefined
      }
      disabled={disabled}
      onChange={(e) => set(key, e.target.value)}
    />
  );
  return (
    <div className="tenant-settings-form-grid">
      {field("address", 2000)}
      {field("city", 120)}
      {field("gstStateCode", 2)}
      {field("pinCode", 6)}
      {field("phone", 32, "tel")}
      {field("email", 255, "email")}
    </div>
  );
}
