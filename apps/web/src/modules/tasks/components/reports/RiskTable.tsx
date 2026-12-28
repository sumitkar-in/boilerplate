import type { TaskAtRisk } from "@boilerplate/contracts";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

export function RiskTable({ rows }: { rows: TaskAtRisk[] }) {
  const { t } = useTranslation();
  if (!rows.length) return <p>{t("tasks.risk.none")}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th scope="col">{t("tasks.plan.task")}</th>
            <th scope="col">{t("tasks.risk.due")}</th>
            <th scope="col">{t("tasks.risk.why")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.taskKey}>
              <th scope="row">
                <Link to={`/tasks/${row.taskKey}`}>
                  {row.taskKey} {row.title}
                </Link>
              </th>
              <td>{row.dueDate ?? "—"}</td>
              <td>
                {row.reasons.map((r) => t(`tasks.risk.${r}`)).join(", ")}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
