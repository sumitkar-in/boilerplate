import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@boilerplate/ui-common";

const QUARTERS = [1, 2, 3, 4];

/** Picks the tax year (by the year it starts in) and the quarter to export. */
export function QuarterExport({
  icon,
  onExport,
}: {
  icon: ReactNode;
  onExport: (year: number, quarter: number) => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const [year, setYear] = useState(new Date().getFullYear());
  const [quarter, setQuarter] = useState(1);
  return (
    <div>
      <label>
        {t("payroll.returns.year")}{" "}
        <input
          type="number"
          value={year}
          onChange={(e) => setYear(Number(e.target.value))}
        />
      </label>{" "}
      <label>
        {t("payroll.returns.quarter")}{" "}
        <select
          value={quarter}
          onChange={(e) => setQuarter(Number(e.target.value))}
        >
          {QUARTERS.map((q) => (
            <option key={q} value={q}>
              {q}
            </option>
          ))}
        </select>
      </label>{" "}
      <Button size="sm" onClick={() => void onExport(year, quarter)}>
        {icon}
        {t("payroll.returns.export")}
      </Button>
      <p>{t("payroll.returns.note")}</p>
    </div>
  );
}
