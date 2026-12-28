import { useTranslation } from "react-i18next";
import { Card, MoneyDisplay, StatusPill } from "@boilerplate/ui-common";
import type { ReconciliationReport } from "../../api/reconciliation";

const FIGURES = [
  "statementMinor",
  "bookMinor",
  "unclearedMinor",
  "unbookedMinor",
  "differenceMinor",
] as const;

/** Statement = book - uncleared + not yet in the books; the difference should be zero. */
export function SummaryCard({ report }: { report: ReconciliationReport }) {
  const { t } = useTranslation();
  const money = (minor: string) => (
    <MoneyDisplay minorUnits={minor} currency={report.currency} />
  );
  return (
    <Card>
      <div className="flex flex-wrap items-center gap-6">
        {FIGURES.map((key) => (
          <div key={key} className="flex flex-col">
            <span className="text-xs text-[var(--text-muted)]">
              {t(`accounting.reconciliation.figures.${key}`)}
            </span>
            <strong>{money(report[key])}</strong>
          </div>
        ))}
        {report.hasStatement && (
          <StatusPill
            label={t(
              report.differenceMinor === "0"
                ? "accounting.reconciliation.reconciled"
                : "accounting.reconciliation.notReconciled",
            )}
            tone={report.differenceMinor === "0" ? "success" : "danger"}
          />
        )}
        {report.overLimit && (
          <StatusPill
            label={t("accounting.reconciliation.overLimit")}
            tone="warning"
          />
        )}
      </div>
      {report.uncleared.length > 0 && (
        <details className="mt-3">
          <summary>
            {t("accounting.reconciliation.uncleared", {
              count: report.uncleared.length,
            })}
          </summary>
          <div className="overflow-x-auto">
            <table className="ui-table mt-2">
              <tbody>
                {report.uncleared.map((e) => (
                  <tr key={`${e.voucherId}:${e.lineNo}`}>
                    <td>{e.voucherDate}</td>
                    <td>{e.number}</td>
                    <td className="text-right">{money(e.amountMinor)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </Card>
  );
}
