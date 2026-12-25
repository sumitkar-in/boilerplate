import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { myStatement, myStatementCompanies } from "../api/perquisites";
import { saveBlob } from "./money";

/** The year's salary and tax statement, by the year the tax year starts in. */
export function StatementDownload() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [year, setYear] = useState(new Date().getFullYear());
  const [company, setCompany] = useState("");
  const { data: companies } = useAsyncData(
    myStatementCompanies,
    t("payroll.loadFailed"),
  );

  async function download() {
    try {
      saveBlob(
        await myStatement(year, company || undefined),
        `salary-statement-${year}.pdf`,
      );
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("payroll.loadFailed"),
        "error",
      );
    }
  }

  return (
    <>
      <label>
        {t("payroll.returns.year")}{" "}
        <input
          type="number"
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
        />
      </label>
      {companies && companies.length > 1 && (
        <select
          aria-label={t("payroll.returns.company")}
          value={company}
          onChange={(e) => setCompany(e.target.value)}
        >
          <option value="">{t("payroll.returns.latestCompany")}</option>
          {companies.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name ?? t("payroll.returns.mainCompany")}
            </option>
          ))}
        </select>
      )}
      <Button size="sm" onClick={() => void download()}>
        <Download size={14} aria-hidden="true" />
        {t("payroll.self.statement")}
      </Button>
    </>
  );
}
