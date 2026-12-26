import { useTranslation } from "react-i18next";
import { useAsyncData } from "@boilerplate/ui-common";
import { complianceDues } from "../api/payroll";

/** Deposits that approved runs have made owed and that have not passed their date. */
export function ComplianceDues() {
  const { t } = useTranslation();
  const { data } = useAsyncData(complianceDues, t("payroll.loadFailed"));
  if (data && !data.installed)
    return <p className="mb-4">{t("payroll.dues.notInstalled")}</p>;
  if (!data?.dues.length) return null;
  return (
    <ul className="mb-4" aria-label={t("payroll.dues.title")}>
      {data.dues.map((d) => (
        <li key={`${d.code}:${d.month}`}>
          {t("payroll.dues.line", {
            what: t(`payroll.dues.codes.${d.code}`),
            month: d.month,
            date: d.dueOn,
          })}
        </li>
      ))}
    </ul>
  );
}
