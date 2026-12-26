import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Card, MoneyDisplay, useAsyncData } from "@boilerplate/ui-common";
import { getEntryReport, getPeriods } from "../../api";

/** Posted entries added up by account for the dates on screen. */
export function EntrySummary({
  kind,
  from,
  to,
}: {
  kind: "expense" | "income";
  from: string;
  to: string;
}) {
  const { t } = useTranslation();
  const load = useCallback(
    async () => ({
      rows: (
        await getEntryReport(kind, {
          from: from || undefined,
          to: to || undefined,
        })
      ).rows,
      currency: (await getPeriods()).baseCurrency,
    }),
    [kind, from, to],
  );
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  if (!data?.currency || !data.rows.length) return null;
  return (
    <div className="px-4 py-2">
      <Card title={t("accounting.entries.summary")}>
        <ul className="flex flex-col gap-1 text-sm">
          {data.rows.map((row) => (
            <li key={row.ledgerId} className="flex justify-between gap-3">
              <span>
                {row.name} ({row.count})
              </span>
              <MoneyDisplay
                minorUnits={row.totalMinor}
                currency={data.currency!}
              />
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
