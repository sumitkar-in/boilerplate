import { Fragment } from "react";
import { useTranslation } from "react-i18next";
import { MoneyDisplay } from "@boilerplate/ui-common";
import type { CashFlow } from "../../api/statements";
import { ledgerLink } from "./ledgerLink";
import { Link } from "react-router-dom";
import { TotalRow } from "./SectionRows";

type Props = { flow: CashFlow; filters: Record<string, string | undefined> };

/** The indirect method: profit, the movements that explain cash, then opening and closing cash. */
export function CashFlowTable({ flow, filters }: Props) {
  const { t } = useTranslation();
  const currency = flow.currency ?? undefined;
  return (
    <div className="overflow-x-auto">
      <table className="ui-table">
        <tbody>
          {(["operating", "investing", "financing"] as const).map((key) => (
            <Fragment key={key}>
              <TotalRow
                label={t(`accounting.statements.classes.${key}`)}
                minor={flow[key].totalMinor}
                currency={currency}
              />
              {key === "operating" && (
                <tr>
                  <td className="ps-8">{t("accounting.statements.profit")}</td>
                  <td className="text-right">
                    <MoneyDisplay
                      minorUnits={flow.profitMinor}
                      currency={currency}
                    />
                  </td>
                </tr>
              )}
              {flow[key].lines.map((l) => (
                <tr key={l.id}>
                  <td className="ps-8">
                    {l.code} {l.name}
                  </td>
                  <td className="text-right">
                    <Link className="underline" to={ledgerLink(l.id, filters)}>
                      <MoneyDisplay
                        minorUnits={l.amountMinor}
                        currency={currency}
                      />
                    </Link>
                  </td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
        <tfoot>
          <TotalRow
            label={t("accounting.statements.openingCash")}
            minor={flow.openingCashMinor}
            currency={currency}
          />
          <TotalRow
            label={t("accounting.statements.netChange")}
            minor={flow.netChangeMinor}
            currency={currency}
          />
          <TotalRow
            label={t("accounting.statements.closingCash")}
            minor={flow.closingCashMinor}
            currency={currency}
          />
        </tfoot>
      </table>
    </div>
  );
}
