import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Card, MoneyDisplay } from "@boilerplate/ui-common";
import type { AgeingReport } from "../../api/receivables";

/** Outstanding amounts per party in the report's buckets, with a totals row. Amounts are exact minor-unit strings. */
export function AgeingTable({ data }: { data: AgeingReport }) {
  const { t } = useTranslation();
  return (
    <Card>
      <div className="overflow-x-auto">
        <table className="ui-table">
          <thead>
            <tr>
              <th>{t("accounting.receivables.party")}</th>
              {data.buckets.map((b) => (
                <th key={b} className="!text-end capitalize whitespace-nowrap">
                  {b}
                </th>
              ))}
              <th className="!text-end whitespace-nowrap">
                {t("accounting.ageing.total")}
              </th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((r) => (
              <tr key={r.partyId}>
                <td className="whitespace-nowrap">
                  <Link
                    className="underline-offset-2 hover:underline"
                    to={`../${data.direction}-invoices?partyId=${r.partyId}&asOf=${data.asOf}`}
                  >
                    {r.partyCode} {r.partyName}
                  </Link>
                </td>
                {r.bucketsMinor.map((m, i) => (
                  <td key={i} className="!text-end whitespace-nowrap">
                    <MoneyDisplay
                      minorUnits={m}
                      currency={data.currency ?? undefined}
                    />
                  </td>
                ))}
                <td className="!text-end whitespace-nowrap font-medium">
                  <MoneyDisplay
                    minorUnits={r.totalMinor}
                    currency={data.currency ?? undefined}
                  />
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th>{t("accounting.ageing.total")}</th>
              {data.totalsMinor.map((m, i) => (
                <th key={i} className="!text-end whitespace-nowrap">
                  <MoneyDisplay
                    minorUnits={m}
                    currency={data.currency ?? undefined}
                  />
                </th>
              ))}
              <th className="!text-end whitespace-nowrap">
                <MoneyDisplay
                  minorUnits={data.totalMinor}
                  currency={data.currency ?? undefined}
                />
              </th>
            </tr>
          </tfoot>
        </table>
      </div>
    </Card>
  );
}
