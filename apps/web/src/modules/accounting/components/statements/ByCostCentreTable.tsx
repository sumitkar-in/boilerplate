import { useTranslation } from "react-i18next";
import { MoneyDisplay } from "@boilerplate/ui-common";
import type { ByCostCentre, CostCentreRow } from "../../api/statements";

/** Income and expense per ledger with a column per cost centre and one for what has none. */
export function ByCostCentreTable({ report }: { report: ByCostCentre }) {
  const { t } = useTranslation();
  const columns = [
    ...report.costCentres.map((c) => ({ key: c.key, title: c.code })),
    {
      key: report.unassignedKey,
      title: t("accounting.statements.unassigned"),
    },
  ];
  const row = (
    key: string,
    label: string,
    cells: Pick<CostCentreRow, "byCostCentre" | "totalMinor">,
    strong = false,
  ) => {
    const Cell = strong ? "th" : "td";
    return (
      <tr key={key}>
        <Cell className="text-left">{label}</Cell>
        {columns.map((c) => (
          <Cell key={c.key} className="text-right">
            <MoneyDisplay
              minorUnits={cells.byCostCentre[c.key] ?? "0"}
              currency={report.currency ?? undefined}
            />
          </Cell>
        ))}
        <Cell className="text-right">
          <MoneyDisplay
            minorUnits={cells.totalMinor}
            currency={report.currency ?? undefined}
          />
        </Cell>
      </tr>
    );
  };
  const ledgers = (rows: CostCentreRow[]) =>
    rows.map((r) => row(r.ledgerId, `${r.code} ${r.name}`, r));
  return (
    <div className="overflow-x-auto">
      <table className="ui-table">
        <thead>
          <tr>
            <th>{t("accounting.reports.ledger")}</th>
            {columns.map((c) => (
              <th key={c.key}>{c.title}</th>
            ))}
            <th>{t("accounting.reports.total")}</th>
          </tr>
        </thead>
        <tbody>
          {ledgers(report.income)}
          {row(
            "income",
            t("accounting.statements.income"),
            report.incomeTotals,
            true,
          )}
          {ledgers(report.expense)}
          {row(
            "expense",
            t("accounting.statements.expense"),
            report.expenseTotals,
            true,
          )}
        </tbody>
        <tfoot>
          {row(
            "profit",
            t("accounting.statements.profit"),
            report.profit,
            true,
          )}
        </tfoot>
      </table>
    </div>
  );
}
