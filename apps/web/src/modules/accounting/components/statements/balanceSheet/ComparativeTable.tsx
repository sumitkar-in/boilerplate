import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { MoneyDisplay } from "@boilerplate/ui-common";
import type { BalanceSheet } from "../../../api/statements";
import { compareRows, flattenSection } from "./rows";

type Props = {
  current: BalanceSheet;
  earlier: BalanceSheet;
  linkTo: (ledgerId: string) => string;
};

const sections = (b: BalanceSheet, t: (k: string) => string) => [
  { key: "assets", title: t("accounting.statements.assets"), data: b.assets },
  {
    key: "liabilities",
    title: t("accounting.statements.liabilities"),
    data: b.liabilities,
  },
  { key: "equity", title: t("accounting.statements.equity"), data: b.equity },
];

const totalRow = (
  label: string,
  current: string,
  earlier: string,
  currency?: string,
) => (
  <tr>
    <th className="text-left">{label}</th>
    {[BigInt(current), BigInt(earlier), BigInt(current) - BigInt(earlier)].map(
      (v, i) => (
        <th key={i} className="text-right">
          <MoneyDisplay minorUnits={v.toString()} currency={currency} />
        </th>
      ),
    )}
  </tr>
);

/** Two dates side by side with the change between them. */
export function ComparativeTable({ current, earlier, linkTo }: Props) {
  const { t } = useTranslation();
  const currency = current.currency ?? undefined;
  const before = sections(earlier, t);
  return (
    <div className="overflow-x-auto">
      <table className="ui-table">
        <thead>
          <tr>
            <th />
            <th className="text-right">{t("accounting.statements.asOf")}</th>
            <th className="text-right">{t("accounting.statements.compareTo")}</th>
            <th className="text-right">{t("accounting.statements.change")}</th>
          </tr>
        </thead>
        <tbody>
          {sections(current, t).map((s, i) => (
            <SectionBlock
              key={s.key}
              title={s.title}
              current={s.data.totalMinor}
              earlier={before[i].data.totalMinor}
              rows={compareRows(
                flattenSection(s.data),
                flattenSection(before[i].data),
              )}
              currency={currency}
              linkTo={linkTo}
            />
          ))}
          {totalRow(
            t("accounting.statements.profitToDate"),
            current.profitToDateMinor,
            earlier.profitToDateMinor,
            currency,
          )}
        </tbody>
        <tfoot>
          {totalRow(
            t("accounting.statements.liabilitiesAndEquity"),
            current.liabilitiesAndEquityMinor,
            earlier.liabilitiesAndEquityMinor,
            currency,
          )}
        </tfoot>
      </table>
    </div>
  );
}

function SectionBlock({
  title,
  current,
  earlier,
  rows,
  currency,
  linkTo,
}: {
  title: string;
  current: string;
  earlier: string;
  rows: ReturnType<typeof compareRows>;
  currency?: string;
  linkTo: (id: string) => string;
}) {
  return (
    <>
      {totalRow(title, current, earlier, currency)}
      {rows.map((r) => (
        <tr key={r.id}>
          <td style={{ paddingInlineStart: `${r.depth * 20 + 12}px` }}>
            {r.label}
          </td>
          {[r.current, r.earlier, r.current - r.earlier].map((v, i) => (
            <td key={i} className="text-right">
              {i === 0 && r.ledgerId ? (
                <Link className="underline" to={linkTo(r.ledgerId)}>
                  <MoneyDisplay minorUnits={v.toString()} currency={currency} />
                </Link>
              ) : (
                <MoneyDisplay minorUnits={v.toString()} currency={currency} />
              )}
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
