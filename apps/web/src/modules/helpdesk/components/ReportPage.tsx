import { useTranslation } from "react-i18next";
import { useAccess, useAsyncData } from "@boilerplate/ui-common";
import { helpdeskReport, type HelpdeskReport } from "../api";
import { SlaForm } from "./SlaForm";

const GROUPS = [
  ["byStatus", "status", "statuses"],
  ["byPriority", "priority", "priorities"],
  ["byCategory", "category", "categories"],
] as const;

/** How requests and feedback are doing, and the time each priority is given. */
export function ReportPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const { data } = useAsyncData(helpdeskReport, t("helpdesk.failed"));
  const counts = (report: HelpdeskReport) =>
    GROUPS.map(([field, heading, names]) => (
      <div key={field}>
        <h3>{t(`helpdesk.${heading}`)}</h3>
        <ul>
          {report[field].map((row) => (
            <li key={row.key}>
              {t(`helpdesk.${names}.${row.key}`)}: {row.count}
            </li>
          ))}
        </ul>
      </div>
    ));

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("helpdesk.tabs.report")}
    >
      <div className="ui-page-body">
        {data && (
          <>
            <p>
              {t("helpdesk.overdueCount", { count: data.overdue })} ·{" "}
              {t("helpdesk.averageResolve")}:{" "}
              {data.averageResolveHours ?? t("helpdesk.noneYet")}
            </p>
            {counts(data)}
          </>
        )}
        {canConfigure && <SlaForm />}
      </div>
    </section>
  );
}
