import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Card, MoneyDisplay, useAsyncData } from "@boilerplate/ui-common";
import { listBookLedgers } from "../../api";

/** Cash in hand, shown beside the bank accounts. */
export function CashBalances({ currency }: { currency: string }) {
  const { t } = useTranslation();
  const load = useCallback(() => listBookLedgers("cash"), []);
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  if (!data?.rows.length) return null;
  return (
    <Card title={t("accounting.daily.cashInHand")}>
      <ul className="text-sm">
        {data.rows.map((ledger) => (
          <li key={ledger.id}>
            {ledger.name}:{" "}
            {ledger.balanceMinor === null ? (
              "—"
            ) : (
              <MoneyDisplay
                minorUnits={ledger.balanceMinor}
                currency={currency}
              />
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
