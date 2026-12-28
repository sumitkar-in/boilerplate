import type { TaskTimesheetEntry } from "@boilerplate/contracts";
import { useTranslation } from "react-i18next";
import { formatDate } from "./format";

export function TimesheetEntries({
  entries,
}: {
  entries: TaskTimesheetEntry[];
}) {
  const { t } = useTranslation();
  const sum = (rows: TaskTimesheetEntry[]) =>
    rows.reduce((total, e) => total + e.minutes, 0);
  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th scope="col">{t("tasks.detail.date")}</th>
              <th scope="col">{t("tasks.timesheets.task")}</th>
              <th scope="col">{t("tasks.detail.minutes")}</th>
              <th scope="col">{t("tasks.timer.billable")}</th>
              <th scope="col">{t("tasks.detail.note")}</th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.logId}>
                <td>{formatDate(e.spentOn)}</td>
                <td>
                  {e.taskKey} {e.title}
                </td>
                <td>{e.minutes}</td>
                <td>{e.billable ? t("tasks.timesheets.yes") : ""}</td>
                <td>{e.note}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p>
        {t("tasks.timesheets.total", {
          total: sum(entries),
          billable: sum(entries.filter((e) => e.billable)),
        })}
      </p>
    </>
  );
}
