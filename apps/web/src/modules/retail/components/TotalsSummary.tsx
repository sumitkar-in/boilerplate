import { useTranslation } from "react-i18next";
import { MoneyDisplay } from "@boilerplate/ui-common";
import type { Totals } from "../api/retail";

/** Subtotal, tax and total as the server worked them out. */
export function TotalsSummary({ totals }: { totals: Totals | null }) {
  const { t } = useTranslation();
  if (!totals) return null;
  const row = (label: string, minor: string, strong = false) => (
    <div className={`flex justify-between ${strong ? "font-semibold" : ""}`}>
      <span>{label}</span>
      <MoneyDisplay minorUnits={minor} currency={totals.currency} />
    </div>
  );
  return (
    <div className="mt-3 ms-auto flex w-full max-w-xs flex-col gap-1">
      {row(t("retail.subtotal"), totals.subtotalMinor)}
      {row(t("retail.tax"), totals.taxMinor)}
      {row(t("retail.total"), totals.totalMinor, true)}
    </div>
  );
}
