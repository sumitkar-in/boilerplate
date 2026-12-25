import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { payCompanies } from "../api/returns";

/** Which company a return or deposit is for. Draws nothing while there is only the main one. */
export function CompanyPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (company: string) => void;
}) {
  const { t } = useTranslation();
  const { data } = useAsyncData(payCompanies, t("payroll.loadFailed"));
  if (!data?.length) return null;
  return (
    <label>
      {t("payroll.returns.company")}{" "}
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="main">{t("payroll.returns.mainCompany")}</option>
        {data.map((c) => (
          <option key={c.id} value={c.id}>
            {c.name}
          </option>
        ))}
      </select>
    </label>
  );
}
