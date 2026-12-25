import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Input, MoneyDisplay, useAsyncData } from "@boilerplate/ui-common";
import { dayReport } from "../api/retail";

const today = () => new Date().toISOString().slice(0, 10);

import { ReportExplorer } from "../components/reports/ReportExplorer";

/** One day at the counter: bills, returns, sales, tax and how the money came in. */
export function DayReportPage() {
  const { t } = useTranslation();
  const [date, setDate] = useState(today());
  const load = useCallback(() => dayReport(date), [date]);
  const { data } = useAsyncData(load, t("retail.failed"));
  const currency = data?.currency ?? "INR";
  const row = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between border-b border-[var(--border)] py-2">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
  const money = (minor: string) => (
    <MoneyDisplay minorUnits={minor} currency={currency} />
  );
  return (
    <section className="max-w-xl" aria-label={t("retail.reports.title")}>
      <Input
        label={t("retail.date")}
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
      />
      {data && (
        <>
          {row(t("retail.reports.bills"), data.bills)}
          {row(t("retail.reports.returns"), data.returns)}
          {row(t("retail.subtotal"), money(data.subtotalMinor))}
          {row(t("retail.tax"), money(data.taxMinor))}
          {row(t("retail.total"), money(data.totalMinor))}
          {row(t("retail.reports.returned"), money(data.returnedMinor))}
          <h3 className="mt-4 font-semibold">{t("retail.reports.byMode")}</h3>
          {data.byMode.map((m) => row(m.name, money(m.amountMinor)))}
        </>
      )}
      <ReportExplorer />
    </section>
  );
}
