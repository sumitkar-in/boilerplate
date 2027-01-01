import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Card, MoneyDisplay, buildQueryString } from "@boilerplate/ui-common";
import type { Dashboard } from "../../api/dashboard";

/** Each figure links to the page it is added up from. */
export function FigureCards({
  data,
  branchId,
}: {
  data: Dashboard;
  branchId?: string;
}) {
  const { t } = useTranslation();
  const currency = data.currency;
  const money = (minor: string) =>
    currency ? <MoneyDisplay minorUnits={minor} currency={currency} /> : "—";
  // The page a figure opens starts on the same dates and branch.
  const range = buildQueryString({ from: data.from, to: data.to, branchId });
  const asOf = buildQueryString({ asOf: data.to, branchId });
  const receipts = buildQueryString({
    from: data.from,
    to: data.to,
    branchId,
    kind: "receipt",
  });
  const cards = [
    {
      key: "income",
      to: "profit-loss",
      value: data.incomeMinor,
      note: data.previous.incomeMinor,
      noteKey: "previous",
    },
    {
      key: "expense",
      to: "profit-loss",
      value: data.expenseMinor,
      note: data.previous.expenseMinor,
      noteKey: "previous",
    },
    {
      key: "profit",
      to: "profit-loss",
      value: data.profitMinor,
      note: data.previous.profitMinor,
      noteKey: "previous",
    },
    { key: "grossProfit", to: "profit-loss", value: data.grossProfitMinor },
    { key: "collections", to: "day-book", value: data.collectionsMinor },
    {
      key: "receivables",
      to: "receivables",
      value: data.receivables.balanceMinor,
      note: data.receivables.overdueMinor,
      noteKey: "overdue",
    },
    {
      key: "payables",
      to: "payables",
      value: data.payables.balanceMinor,
      note: data.payables.overdueMinor,
      noteKey: "overdue",
    },
    { key: "cash", to: "cash-book", value: data.cashMinor },
    { key: "bank", to: "bank-book", value: data.bankMinor },
  ];
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => (
        <Card key={card.key} title={t(`accounting.dashboard.${card.key}`)}>
          <Link
            to={`../${card.to}${card.key === "collections" ? receipts : ["receivables", "payables"].includes(card.key) ? asOf : range}`}
            className="text-lg font-semibold"
          >
            {money(card.value)}
          </Link>
          {card.note !== undefined && (
            <p className="text-sm">
              {t(`accounting.dashboard.${card.noteKey}`)}: {money(card.note)}
            </p>
          )}
        </Card>
      ))}
      <Card title={t("accounting.dashboard.approvals")}>
        <Link to="../approvals" className="text-lg font-semibold">
          {data.pendingApprovals}
        </Link>
      </Card>
    </div>
  );
}
