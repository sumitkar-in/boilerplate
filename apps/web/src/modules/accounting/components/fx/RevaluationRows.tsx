import { useTranslation } from "react-i18next";
import { MoneyDisplay } from "@boilerplate/ui-common";
import type { Revaluation } from "../../api/fx";

/** What the open bills are worth at the closing rates, against the books. */
export function RevaluationRows({ found }: { found: Revaluation }) {
  const { t } = useTranslation();
  const money = (minorUnits: string) => (
    <MoneyDisplay minorUnits={minorUnits} currency={found.currency} />
  );
  return (
    <table className="w-full text-left">
      <thead>
        <tr>
          <th>{t("accounting.fx.currency")}</th>
          <th>{t("accounting.fx.baseOutstanding")}</th>
          <th>{t("accounting.fx.atClosing")}</th>
          <th>{t("accounting.fx.gain")}</th>
        </tr>
      </thead>
      <tbody>
        {found.rows.map((r) => (
          <tr key={r.currency + r.direction}>
            <td>
              {r.currency} ({t(`accounting.fx.sides.${r.direction}`)})
            </td>
            <td>{money(r.carriedMinor)}</td>
            <td>{money(r.valueMinor)}</td>
            <td>{money(r.gainMinor)}</td>
          </tr>
        ))}
        <tr>
          <th colSpan={3}>{t("accounting.fx.toBook")}</th>
          <td>{money(found.adjustmentMinor)}</td>
        </tr>
      </tbody>
    </table>
  );
}
