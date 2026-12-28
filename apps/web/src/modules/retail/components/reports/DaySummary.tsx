import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Input,
  MoneyDisplay,
  StatCard,
  useAsyncData,
} from "@boilerplate/ui-common";
import { dayReport } from "../../api/retail";

/** The date as the counter's own clock has it, not UTC. */
const today = () => new Date().toLocaleDateString("en-CA");

/** One day at the counter: bills, returns, sales, tax and how the money came in. */
export function DaySummary() {
  const { t } = useTranslation();
  const [date, setDate] = useState(today);
  const load = useCallback(() => dayReport(date), [date]);
  const { data } = useAsyncData(load, t("retail.failed"));
  const money = (minor: string) => (
    <MoneyDisplay minorUnits={minor} currency={data?.currency ?? "INR"} />
  );

  return (
    <section
      className="flex flex-col gap-3 rounded-lg border border-[var(--border)] p-4"
      aria-label={t("retail.reports.title")}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-semibold">{t("retail.reports.title")}</h2>
        <div className="w-44 [&_.ui-field]:mb-0">
          <Input
            type="date"
            aria-label={t("retail.date")}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </div>
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <StatCard
              label={t("retail.total")}
              value={money(data.totalMinor)}
            />
            <StatCard
              label={t("retail.subtotal")}
              value={money(data.subtotalMinor)}
            />
            <StatCard label={t("retail.tax")} value={money(data.taxMinor)} />
            <StatCard label={t("retail.reports.bills")} value={data.bills} />
            <StatCard
              label={t("retail.reports.returns")}
              value={data.returns}
            />
            <StatCard
              label={t("retail.reports.returned")}
              value={money(data.returnedMinor)}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <h3 className="font-semibold">{t("retail.reports.byMode")}</h3>
            {data.byMode.length === 0 && (
              <span className="opacity-70">
                {t("retail.reports.noPayments")}
              </span>
            )}
            {data.byMode.map((m) => (
              <span
                key={m.modeId}
                className="flex gap-2 rounded-md border border-[var(--border)] px-3 py-1"
              >
                <span className="opacity-70">{m.name}</span>
                {money(m.amountMinor)}
              </span>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
