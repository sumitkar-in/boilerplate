import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Input, MoneyDisplay, useAsyncData } from "@boilerplate/ui-common";
import { cashierReport } from "../../api/register";

const day = (d: Date) => d.toLocaleDateString("en-CA");

/** Sales, returns and drawer differences for each cashier over a range of days. */
export function CashierReport({ currency }: { currency: string }) {
  const { t } = useTranslation();
  const [from, setFrom] = useState(() => day(new Date()));
  const [to, setTo] = useState(() => day(new Date()));
  const load = useCallback(() => cashierReport(from, to), [from, to]);
  const { data } = useAsyncData(load, t("retail.failed"));
  const money = (minor: string) => (
    <MoneyDisplay minorUnits={minor} currency={currency} />
  );
  const heads = [
    "cashier",
    "employee",
    "bills",
    "sales",
    "returns",
    "returned",
    "difference",
  ];

  return (
    <section>
      <h2 className="mb-2 font-semibold">{t("retail.register.byCashier")}</h2>
      <div className="flex max-md:flex-wrap gap-3">
        <Input
          type="date"
          label={t("retail.register.from")}
          value={from}
          onChange={(e) => setFrom(e.target.value)}
        />
        <Input
          type="date"
          label={t("retail.register.to")}
          value={to}
          onChange={(e) => setTo(e.target.value)}
        />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              {heads.map((h) => (
                <th key={h} className="text-start">
                  {t(`retail.register.cols.${h}`)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(data ?? []).map((r) => (
              <tr key={r.userId} className="border-t border-[var(--border)]">
                <td>{r.name}</td>
                <td>{r.employeeName}</td>
                <td>{r.bills}</td>
                <td>{money(r.salesMinor)}</td>
                <td>{r.returns}</td>
                <td>{money(r.returnedMinor)}</td>
                <td>{money(r.differenceMinor)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
