import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { ErrorState, MoneyDisplay, useAsyncData } from "@boilerplate/ui-common";
import { getDailyBook } from "../api";

type Props = {
  ledgerId: string;
  from: string;
  to: string;
  branchId?: string;
  currency: string;
};

/** Each day's opening, money in, money out and closing for a cash or bank ledger. */
export function DailyClosing({
  ledgerId,
  from,
  to,
  branchId,
  currency,
}: Props) {
  const { t } = useTranslation();
  const load = useCallback(
    () => getDailyBook({ ledgerId, from, to, branchId }),
    [ledgerId, from, to, branchId],
  );
  const { data, error } = useAsyncData(load, t("accounting.loadFailed"));
  if (error) return <ErrorState title={error} />;
  if (!data?.rows.length) return null;
  return (
    <div className="overflow-x-auto px-4">
      <table className="ui-table">
        <thead>
          <tr>
            <th>{t("accounting.reports.date")}</th>
            <th>{t("accounting.daily.opening")}</th>
            <th>{t("accounting.daily.received")}</th>
            <th>{t("accounting.daily.paid")}</th>
            <th>{t("accounting.daily.closing")}</th>
          </tr>
        </thead>
        <tbody>
          {data.rows.map((row) => (
            <tr key={row.date}>
              <td>{row.date}</td>
              {(
                [
                  "openingMinor",
                  "receivedMinor",
                  "paidMinor",
                  "closingMinor",
                ] as const
              ).map((key) => (
                <td key={key}>
                  <MoneyDisplay minorUnits={row[key]} currency={currency} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
