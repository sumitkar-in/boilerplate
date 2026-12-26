import { useTranslation } from "react-i18next";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { formatMoney } from "@boilerplate/contracts";
import { Card } from "@boilerplate/ui-common";
import type { Dashboard } from "../../api/dashboard";

const HEIGHT = 280;

/** Income against expense, month by month. */
export function MonthlyChart({ data }: { data: Dashboard }) {
  const { t, i18n } = useTranslation();
  const currency = data.currency;
  if (!currency || !data.months.length) return null;
  const rows = data.months.map((m) => ({
    month: m.month,
    income: Number(m.incomeMinor),
    expense: Number(m.expenseMinor),
    profit: Number(m.profitMinor),
  }));
  // Chart values only position the bars; the labels are formatted from the same minor units.
  const show = (v: unknown) => formatMoney(String(v), currency, i18n.language);
  return (
    <Card title={t("accounting.dashboard.monthly")}>
      <ResponsiveContainer width="100%" height={HEIGHT}>
        <BarChart data={rows}>
          <CartesianGrid strokeDasharray="3 3" />
          <XAxis dataKey="month" />
          <YAxis tickFormatter={show} width={100} />
          <Tooltip formatter={show} />
          <Legend />
          <Bar
            dataKey="income"
            name={t("accounting.dashboard.income")}
            fill="var(--color-success, #15803d)"
          />
          <Bar
            dataKey="expense"
            name={t("accounting.dashboard.expense")}
            fill="var(--color-danger, #b91c1c)"
          />
          <Bar
            dataKey="profit"
            name={t("accounting.dashboard.profit")}
            fill="var(--color-primary, #1d4ed8)"
          />
        </BarChart>
      </ResponsiveContainer>
    </Card>
  );
}
