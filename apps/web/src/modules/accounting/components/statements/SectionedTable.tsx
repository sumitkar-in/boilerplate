import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { MoneyDisplay } from "@boilerplate/ui-common";
import type { SectionedProfitLoss } from "../../api/sections";

type Props = { report: SectionedProfitLoss; linkTo: (ledgerId: string) => string };
/** Which subtotal follows which section. */
const AFTER = {
  cost_of_sales: "grossProfitMinor",
  operating_expense: "operatingProfitMinor",
  finance_cost: "profitBeforeTaxMinor",
  tax: "netProfitMinor",
} as const;

export function SectionedTable({ report, linkTo }: Props) {
  const { t } = useTranslation();
  const currency = report.currency ?? undefined;
  const cells = (values: string[]) =>
    values.map((v, i) => (
      <td key={i}>
        <MoneyDisplay minorUnits={v} currency={currency} />
      </td>
    ));
  return (
    <div className="overflow-x-auto">
      <table className="ui-table">
        <thead>
          <tr>
            <th>{t("accounting.reports.ledger")}</th>
            {report.columns.map((c, i) => (
              <th key={i}>{c.from || c.to ? `${c.from ?? ""} – ${c.to ?? ""}` : ""}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {report.sections.map((s) => {
            const after = AFTER[s.key as keyof typeof AFTER];
            return (
              <Fragment key={s.key}>
                <tr>
                  <th colSpan={report.columns.length + 1}>{t(`accounting.sections.${s.key}`)}</th>
                </tr>
                {s.lines.map((l) => (
                  <tr key={l.id}>
                    <td style={{ paddingInlineStart: "1.5rem" }}>
                      <Link className="underline" to={linkTo(l.id)}>
                        {l.code} {l.name}
                      </Link>
                    </td>
                    {cells(l.amountsMinor)}
                  </tr>
                ))}
                <tr>
                  <td>{t("accounting.reports.total")}</td>
                  {cells(s.totalsMinor)}
                </tr>
                {after && (
                  <tr className="font-semibold">
                    <td>{t(`accounting.sections.${after}`)}</td>
                    {cells(report[after])}
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
