import { useTranslation } from "react-i18next";
import { MoneyDisplay } from "@boilerplate/ui-common";
import type { LedgerReport } from "../api";
import { BalanceCell } from "./BalanceCell";

type Props = { report: LedgerReport; currency: string };

/** What the listed lines add up to, and the same length of time just before. */
export function LedgerTotals({ report, currency }: Props) {
  const { t } = useTranslation();
  const pair = (label: string, debit: string, credit: string) => (
    <div className="flex gap-2">
      <span className="text-[var(--text-muted)]">{label}:</span>
      {t("accounting.chart.debit")}{" "}
      <MoneyDisplay minorUnits={debit} currency={currency} />
      {t("accounting.chart.credit")}{" "}
      <MoneyDisplay minorUnits={credit} currency={currency} />
    </div>
  );
  return (
    <div className="flex flex-wrap items-center gap-6 border-b border-[var(--border)] bg-[var(--surface-soft)] px-4 py-2.5 text-sm">
      {(["opening", "closing"] as const).map((key) => (
        <div key={key}>
          <span className="text-[var(--text-muted)]">
            {t(`accounting.reports.${key}`)}:{" "}
          </span>
          <BalanceCell bal={report[key]} currency={currency} />
        </div>
      ))}
      {pair(
        t("accounting.ledgerFilters.listed"),
        report.matchedDebitMinor,
        report.matchedCreditMinor,
      )}
      {report.previous &&
        pair(
          t("accounting.ledgerFilters.previous"),
          report.previous.debitMinor,
          report.previous.creditMinor,
        )}
    </div>
  );
}
