import { useAccess } from "@boilerplate/ui-common";
import {
  CalendarClock,
  ChartColumn,
  Clock,
  Gauge,
  Inbox,
  Layers,
  Search,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

/** The module's other pages. */
export function TaskLinks() {
  const { t } = useTranslation();
  const { isAdmin } = useAccess();
  const pages = [
    ["search", "find", Search],
    ["reports", "reports", ChartColumn],
    ["portfolios", "portfolio", Layers],
    ...(isAdmin ? ([["workload", "workload", Gauge]] as const) : []),
    ["requests", "requests", Inbox],
    ["timesheets", "timesheets", Clock],
    ["exports", "exports", CalendarClock],
  ] as const;
  return (
    <nav aria-label={t("tasks.pages")} className="flex flex-wrap gap-1">
      {pages.map(([path, name, Icon]) => (
        <Link
          key={path}
          to={`/tasks/${path}`}
          className="inline-flex min-h-8 items-center gap-1.5 rounded px-2 text-sm text-[var(--text)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-h)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
        >
          <Icon size={14} aria-hidden="true" />
          {t(`tasks.${name}.title`)}
        </Link>
      ))}
    </nav>
  );
}
