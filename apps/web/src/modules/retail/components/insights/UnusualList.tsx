import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Input, MoneyDisplay, useAsyncData } from "@boilerplate/ui-common";
import { getUnusual } from "../../api/insights";

const day = (d: Date) => d.toLocaleDateString("en-CA");
const MONTH_MS = 30 * 86_400_000;

/** Bills and cashiers worth a second look. */
export function UnusualList() {
  const { t } = useTranslation();
  const [from, setFrom] = useState(() => day(new Date(Date.now() - MONTH_MS)));
  const [to, setTo] = useState(() => day(new Date()));
  const load = useCallback(() => getUnusual({ from, to }), [from, to]);
  const { data } = useAsyncData(load, t("retail.failed"));
  const money = (minorUnits: string) => (
    <MoneyDisplay
      minorUnits={minorUnits}
      currency={data?.currency ?? undefined}
    />
  );

  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-semibold">{t("retail.insights.unusualTitle")}</h2>
      <p className="text-sm opacity-70">{t("retail.insights.unusualNote")}</p>
      <div className="flex max-md:flex-wrap gap-2 [&_.ui-field]:mb-0">
        <Input
          type="date"
          label={t("retail.analytics.from")}
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        <Input
          type="date"
          label={t("retail.analytics.to")}
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
      </div>
      {data && !data.bills.length && !data.cashiers.length && (
        <p>{t("retail.insights.nothing")}</p>
      )}
      <ul className="flex flex-col gap-1 text-sm">
        {data?.bills.map((b) => (
          <li key={`${b.number}:${b.kind}`}>
            {b.date} · {b.number} · {money(b.totalMinor)} ·{" "}
            {t(`retail.insights.kinds.${b.kind}`)}
          </li>
        ))}
        {data?.cashiers.map((c) => (
          <li key={c.cashierId}>
            {c.cashier} · {t("retail.insights.returned")}{" "}
            {money(c.returnedMinor)} · {t("retail.insights.sold")}{" "}
            {money(c.soldMinor)}
          </li>
        ))}
      </ul>
    </section>
  );
}
