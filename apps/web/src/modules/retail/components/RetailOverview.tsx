import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { MoneyDisplay, useAsyncData } from "@boilerplate/ui-common";
import { retailOverview } from "../api/reports";

/** Today's and this month's retail figures on the home page. Shows nothing to someone who may not read them. */
export function RetailOverview({ reportsPath }: { reportsPath: string }) {
  const { t } = useTranslation();
  const load = useCallback(
    () =>
      retailOverview(new Date().toLocaleDateString("en-CA")).catch(() => null),
    [],
  );
  const { data } = useAsyncData(load, t("retail.failed"));
  if (!data) return null;
  const money = (minor: string) => (
    <MoneyDisplay minorUnits={minor} currency={data.currency} />
  );
  const tiles = [
    ["todaySales", money(data.todayMinor)],
    ["monthSales", money(data.monthMinor)],
    ["monthBills", data.monthBills],
    ...(data.monthPurchasesMinor === null
      ? []
      : [["monthPurchases", money(data.monthPurchasesMinor)] as const]),
  ] as const;
  const list = (
    title: string,
    rows: Array<{ key: string; name: string; value: string }>,
  ) =>
    rows.length > 0 && (
      <div className="min-w-56 flex-1">
        <h3 className="mb-1 font-semibold">{title}</h3>
        <ul className="text-sm">
          {rows.map((r) => (
            <li key={r.key} className="flex justify-between gap-3">
              <span>{r.name}</span>
              {money(r.value)}
            </li>
          ))}
        </ul>
      </div>
    );

  return (
    <section
      className="card mt-6 retail-overview"
      aria-label={t("retail.overview.title")}
    >
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">{t("retail.overview.title")}</h2>
        <Link to={reportsPath}>{t("retail.overview.reports")}</Link>
      </div>
      <dl className="retail-overview__tiles my-2 flex flex-wrap gap-6">
        {tiles.map(([key, value]) => (
          <div key={key}>
            <dt className="text-sm opacity-70">
              {t(`retail.overview.${key}`)}
            </dt>
            <dd className="text-xl font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap gap-6">
        {list(
          t("retail.overview.branches"),
          data.branches.length > 1
            ? data.branches.map((b) => ({
                key: b.id,
                name: b.name,
                value: b.monthMinor,
              }))
            : [],
        )}
        {list(
          t("retail.overview.top"),
          data.top.map((p) => ({
            key: p.itemId,
            name: p.name,
            value: p.valueMinor,
          })),
        )}
      </div>
    </section>
  );
}
