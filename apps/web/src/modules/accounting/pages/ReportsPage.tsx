import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Card } from "@boilerplate/ui-common";
import { REPORT_CATALOG } from "../components/reports/catalog";
import { ReportSchedules } from "../components/reports/ReportSchedules";

/** A searchable directory of the module's reports. */
export function ReportsPage() {
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const wanted = search.trim().toLowerCase();
  const name = (id: string) => t(`accounting.reportList.names.${id}`);
  const shown = REPORT_CATALOG.map((c) => ({
    ...c,
    reports: c.reports.filter((r) => name(r.id).toLowerCase().includes(wanted)),
  })).filter((c) => c.reports.length > 0);

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.reportList.title")}
    >
      <div className="flex flex-col gap-4 p-4">
        <ReportSchedules />
        <input
          className="ui-input"
          type="search"
          value={search}
          aria-label={t("accounting.reportList.search")}
          placeholder={t("accounting.reportList.search")}
          onChange={(e) => setSearch(e.target.value)}
        />
        <div className="grid max-md:grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {shown.map((c) => (
            <Card
              key={c.category}
              title={t(`accounting.reportList.categories.${c.category}`)}
            >
              <ul className="flex flex-col gap-1 text-sm">
                {c.reports.map((r) => (
                  <li key={r.id}>
                    {r.path ? (
                      <Link to={`../${r.path}`}>{name(r.id)}</Link>
                    ) : (
                      <span className="text-[var(--text-muted)]">
                        {name(r.id)} ({t("accounting.reportList.notBuilt")})
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      </div>
    </section>
  );
}
