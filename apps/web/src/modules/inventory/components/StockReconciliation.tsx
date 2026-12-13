import { useTranslation } from "react-i18next";
import {
  decimalsForCurrency,
  formatMinorUnits,
  useAsyncData,
} from "@boilerplate/ui-common";
import { getStockReconciliation } from "../api/stock";

/** One line: does the shelf value match the inventory ledger. Hidden when the tenant has no Accounting. */
export function StockReconciliation() {
  const { t, i18n } = useTranslation();
  const { data } = useAsyncData(
    getStockReconciliation,
    t("inventory.loadFailed"),
  );
  if (!data || !data.linked) return null;
  const cur = data.currency;
  const money = (minor: string) =>
    cur
      ? `${cur} ${formatMinorUnits(minor, i18n.language, decimalsForCurrency(cur))}`
      : minor;
  let text = t("inventory.stock.reconUnmapped");
  if (data.mapped && data.differenceMinor !== null) {
    text = data.inSync
      ? t("inventory.stock.reconInSync")
      : t("inventory.stock.reconDiff", {
          stock: money(data.stockValueMinor),
          ledger: money(data.ledgerBalanceMinor ?? "0"),
          diff: money(data.differenceMinor),
        });
  }
  return (
    <p className="mt-3 text-sm" role="status">
      <strong>{t("inventory.stock.reconTitle")}: </strong>
      {text}
    </p>
  );
}
