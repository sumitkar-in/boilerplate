import type { TaskPlan } from "@boilerplate/contracts";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

export function SlipTable({ plan }: { plan: TaskPlan }) {
  const { t } = useTranslation();
  return (
    <>
      <p>{t("tasks.plan.added", { count: plan.addedSince })}</p>
      {plan.slips.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th scope="col">{t("tasks.plan.task")}</th>
                <th scope="col">{t("tasks.plan.was")}</th>
                <th scope="col">{t("tasks.plan.is")}</th>
                <th scope="col">{t("tasks.plan.slip")}</th>
              </tr>
            </thead>
            <tbody>
              {plan.slips.map((slip) => (
                <tr key={slip.taskId}>
                  <th scope="row">
                    <Link to={`/tasks/${slip.taskKey}`}>
                      {slip.taskKey} {slip.title}
                    </Link>
                  </th>
                  <td>{slip.baselineDue ?? "—"}</td>
                  <td>{slip.due ?? "—"}</td>
                  <td>{slip.slipDays ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p>{t("tasks.plan.unchanged")}</p>
      )}
    </>
  );
}
