import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Card, MoneyDisplay, useAsyncData } from "@boilerplate/ui-common";
import { listDuplicates } from "../../api/reconciliation";

/** Statement lines that appear more than once, to be checked against the bank. */
export function DuplicatesCard({
  bankAccountId,
  currency,
}: {
  bankAccountId: string;
  currency: string;
}) {
  const { t } = useTranslation();
  const load = useCallback(
    () => listDuplicates(bankAccountId),
    [bankAccountId],
  );
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  if (!data?.rows.length) return null;
  return (
    <Card title={t("accounting.suggestions.duplicates")}>
      <ul className="text-sm">
        {data.rows.map((row) => (
          <li
            key={`${row.lineDate}-${row.amountMinor}-${row.reference}-${row.description}`}
          >
            {row.lineDate} · {row.description} ·{" "}
            <MoneyDisplay minorUnits={row.amountMinor} currency={currency} /> ×{" "}
            {row.count}
          </li>
        ))}
      </ul>
    </Card>
  );
}
