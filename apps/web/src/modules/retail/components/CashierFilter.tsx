import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Select, useAsyncData } from "@boilerplate/ui-common";
import { billCashiers } from "../api/retail";

type Props = { value: string; onChange: (cashierId: string) => void };

/** Narrows the bills to one person's. */
export function CashierFilter({ value, onChange }: Props) {
  const { t } = useTranslation();
  const load = useCallback(() => billCashiers(), []);
  const { data } = useAsyncData(load, t("retail.failed"));
  return (
    <Select
      aria-label={t("retail.cashier.column")}
      value={value}
      options={[
        { value: "", label: t("retail.cashier.all") },
        ...(data ?? []).map((c) => ({ value: c.id, label: c.name })),
      ]}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}
