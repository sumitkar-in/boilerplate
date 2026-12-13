import { useTranslation } from "react-i18next";
import { Card, MoneyDisplay } from "@boilerplate/ui-common";
import type { BalanceSheet, StatementSection } from "../../../api/statements";
import { SectionRows, TotalRow } from "../SectionRows";
import type { BalanceSheetView } from "./views";

type Props = {
  view: Exclude<BalanceSheetView, "comparative">;
  data: BalanceSheet;
  linkTo: (ledgerId: string) => string;
};

/** The single-date layouts: stacked, equity and liabilities first, side by side, and groups only. */
export function LayoutTables({ view, data, linkTo }: Props) {
  const { t } = useTranslation();
  const currency = data.currency ?? undefined;
  const section = (title: string, s: StatementSection, groupsOnly = false) =>
    groupsOnly ? (
      <>
        <TotalRow label={title} minor={s.totalMinor} currency={currency} />
        {s.groups.map((g) => (
          <tr key={g.id}>
            <td style={{ paddingInlineStart: "32px" }}>{g.name}</td>
            <td className="text-right">
              <MoneyDisplay minorUnits={g.amountMinor} currency={currency} />
            </td>
          </tr>
        ))}
      </>
    ) : (
      <SectionRows
        title={title}
        section={s}
        currency={currency}
        linkTo={linkTo}
      />
    );
  const assets = (g = false) =>
    section(t("accounting.statements.assets"), data.assets, g);
  const liabilities = (g = false) =>
    section(t("accounting.statements.liabilities"), data.liabilities, g);
  const equity = (g = false) =>
    section(t("accounting.statements.equity"), data.equity, g);
  const profit = (
    <TotalRow
      label={t("accounting.statements.profitToDate")}
      minor={data.profitToDateMinor}
      currency={currency}
    />
  );
  const totalAssets = (
    <TotalRow
      label={t("accounting.statements.totalAssets")}
      minor={data.assets.totalMinor}
      currency={currency}
    />
  );
  const totalLE = (
    <TotalRow
      label={t("accounting.statements.liabilitiesAndEquity")}
      minor={data.liabilitiesAndEquityMinor}
      currency={currency}
    />
  );

  if (view === "horizontal") {
    return (
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="min-w-0">
          <Card>
            <div className="overflow-x-auto">
              <table
                className="ui-table"
                style={{ minWidth: 0, width: "100%" }}
              >
                <tbody>
                  {equity()}
                  {profit}
                  {liabilities()}
                </tbody>
                <tfoot>{totalLE}</tfoot>
              </table>
            </div>
          </Card>
        </div>
        <div className="min-w-0">
          <Card>
            <div className="overflow-x-auto">
              <table
                className="ui-table"
                style={{ minWidth: 0, width: "100%" }}
              >
                <tbody>{assets()}</tbody>
                <tfoot>{totalAssets}</tfoot>
              </table>
            </div>
          </Card>
        </div>
      </div>
    );
  }
  const groupsOnly = view === "condensed";
  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="ui-table" style={{ minWidth: 0, width: "100%" }}>
          <tbody>
            {view === "report" ? (
              <>
                {equity()}
                {profit}
                {liabilities()}
                {totalLE}
                {assets()}
                {totalAssets}
              </>
            ) : (
              <>
                {assets(groupsOnly)}
                {liabilities(groupsOnly)}
                {equity(groupsOnly)}
                {profit}
              </>
            )}
          </tbody>
          {view !== "report" && <tfoot>{totalLE}</tfoot>}
        </table>
      </div>
    </Card>
  );
}
