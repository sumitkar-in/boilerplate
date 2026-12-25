import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import { Button, useToast } from "@boilerplate/ui-common";
import { myStatement } from "../api/perquisites";
import { saveBlob } from "./money";

/** The year's salary and tax statement, by the year the tax year starts in. */
export function StatementDownload() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [year, setYear] = useState(new Date().getFullYear());

  async function download() {
    try {
      saveBlob(await myStatement(year), `salary-statement-${year}.pdf`);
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
      <Button size="sm" onClick={() => void download()}>
        <Download size={14} aria-hidden="true" />
        {t("payroll.self.statement")}
      </Button>
    </>
  );
}
