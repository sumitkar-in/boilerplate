import { useAccess } from "@boilerplate/ui-common";
import { ChartColumn, Clock, Search } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

/** The module's other pages. */
export function TaskLinks() {
  const { t } = useTranslation();
  const { isAdmin } = useAccess();
  return (
    <>
      <Link to="/tasks/portfolios" className="text-sm">
        {t("tasks.portfolio.title")}
      </Link>
      {isAdmin && (
        <Link to="/tasks/workload" className="text-sm">
          {t("tasks.workload.title")}
        </Link>
      )}
      <Link to="/tasks/exports" className="text-sm">
        {t("tasks.exports.title")}
      </Link>
      <Link to="/tasks/requests" className="text-sm">
        {t("tasks.requests.title")}
      </Link>
      <Link to="/tasks/search" className="flex items-center gap-1 text-sm">
        <Search size={14} aria-hidden="true" />
        {t("tasks.find.title")}
      </Link>
      <Link to="/tasks/reports" className="flex items-center gap-1 text-sm">
        <ChartColumn size={14} aria-hidden="true" />
        {t("tasks.reports.title")}
      </Link>
      <Link to="/tasks/timesheets" className="flex items-center gap-1 text-sm">
        <Clock size={14} aria-hidden="true" />
        {t("tasks.timesheets.title")}
      </Link>
    </>
  );
}
