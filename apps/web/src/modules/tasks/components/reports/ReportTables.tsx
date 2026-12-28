import type { TaskProjectReport } from "@boilerplate/contracts";
import { useTranslation } from "react-i18next";

export function WorkloadTable({
  rows,
}: {
  rows: TaskProjectReport["workload"];
}) {
  const { t } = useTranslation();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th scope="col">{t("tasks.reports.person")}</th>
            <th scope="col">{t("tasks.reports.open")}</th>
            <th scope="col">{t("tasks.reports.overdue")}</th>
            <th scope="col">{t("tasks.reports.estimate")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.employeeId ?? "none"}>
              <td>{row.name ?? t("tasks.reports.unassigned")}</td>
              <td>{row.open}</td>
              <td>{row.overdue}</td>
              <td>{row.estimateMinutes}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** The flow chart's figures, for anyone who cannot read it from colour. */
export function FlowTable({ flow }: { flow: TaskProjectReport["flow"] }) {
  const { t } = useTranslation();
  return (
    <details>
      <summary>{t("tasks.reports.asTable")}</summary>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th scope="col">{t("tasks.detail.date")}</th>
              <th scope="col">{t("tasks.reports.todo")}</th>
              <th scope="col">{t("tasks.reports.inProgress")}</th>
              <th scope="col">{t("tasks.reports.done")}</th>
            </tr>
          </thead>
          <tbody>
            {flow.map((day) => (
              <tr key={day.date}>
                <td>{day.date}</td>
                <td>{day.todo}</td>
                <td>{day.inProgress}</td>
                <td>{day.done}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
