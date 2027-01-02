import { useTranslation } from "react-i18next";
import { Card, MoneyDisplay } from "@boilerplate/ui-common";
import type { Dashboard } from "../../api/dashboard";

/** Income and expense by top-level group, and profit by branch where there is more than one. */
export function Breakdown({ data }: { data: Dashboard }) {
  const { t } = useTranslation();
  const currency = data.currency;
  if (!currency) return null;
  const branches = data.branches.length > 1 ? data.branches : [];
  const lists = [
    { key: "income", rows: data.groups.income },
    { key: "expense", rows: data.groups.expense },
    {
      key: "branches",
      rows: branches.map((b) => ({
        name: b.name === "none" ? t("accounting.dashboard.noBranch") : b.name,
        amountMinor: b.profitMinor,
      })),
    },
  ].filter((l) => l.rows.length > 0);
  return (
    <div className="grid max-md:grid-cols-1 gap-3 md:grid-cols-3">
      {lists.map((list) => (
        <Card key={list.key} title={t(`accounting.dashboard.by.${list.key}`)}>
          <ul className="flex flex-col gap-1 text-sm">
            {list.rows.map((row) => (
              <li key={row.name} className="flex justify-between gap-3">
                <span>{row.name}</span>
                <MoneyDisplay
                  minorUnits={row.amountMinor}
                  currency={currency}
                />
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}
