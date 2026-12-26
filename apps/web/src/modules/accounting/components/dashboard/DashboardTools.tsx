import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Button } from "@boilerplate/ui-common";
import { SavedViews } from "../../../../core/components/SavedViews";
import type { Dashboard } from "../../api/dashboard";
import { downloadCsv } from "../budgets/downloadCsv";
import { WIDGETS, type DashboardView, type Widget } from "./widgets";

const NEW = ["expenses", "income", "vouchers"] as const;
const FIGURES = ["incomeMinor", "expenseMinor", "profitMinor"] as const;

/** Quick entry, export, and which parts to show (kept as saved views). */
export function DashboardTools({
  data,
  view,
  onView,
}: {
  data: Dashboard;
  view: DashboardView;
  onView: (view: DashboardView) => void;
}) {
  const { t } = useTranslation();
  const toggle = (w: Widget) =>
    onView({
      hidden: view.hidden.includes(w)
        ? view.hidden.filter((h) => h !== w)
        : [...view.hidden, w],
    });
  // Amounts are exported in minor units, as the header says.
  const exportCsv = () =>
    downloadCsv("accounting-dashboard.csv", [
      ["month", ...FIGURES],
      ...data.months.map((m) => [m.month, ...FIGURES.map((f) => m[f])]),
    ]);

  return (
    <div className="flex flex-wrap items-center gap-3 text-sm">
      {NEW.map((path) => (
        <Link key={path} to={`../${path}`}>
          {t(`accounting.dashboard.new.${path}`)}
        </Link>
      ))}
      <Button size="sm" variant="outline" onClick={exportCsv}>
        {t("accounting.dashboard.export")}
      </Button>
      {WIDGETS.map((w) => (
        <label key={w} className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={!view.hidden.includes(w)}
            onChange={() => toggle(w)}
          />
          {t(`accounting.dashboard.widgets.${w}`)}
        </label>
      ))}
      <SavedViews
        viewKey="accounting.dashboard"
        current={view}
        onApply={(state) =>
          onView({ hidden: (state as Partial<DashboardView>).hidden ?? [] })
        }
      />
    </div>
  );
}
