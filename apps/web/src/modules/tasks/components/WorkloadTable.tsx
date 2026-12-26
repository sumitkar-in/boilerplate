import type { TaskWorkload } from "@boilerplate/contracts";
import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";

export function WorkloadTable({ data }: { data: TaskWorkload }) {
  const { t } = useTranslation();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th scope="col">{t("tasks.workload.person")}</th>
            {data.weeks.map((week) => (
              <th scope="col" key={week}>
                {week}
              </th>
            ))}
            <th scope="col">{t("tasks.workload.unestimated")}</th>
            <th scope="col">{t("tasks.workload.unscheduled")}</th>
          </tr>
        </thead>
        <tbody>
          {data.people.map((person) => (
            <tr key={person.employeeId}>
              <th scope="row">{person.name}</th>
              {person.weeks.map((week, i) => (
                <td key={data.weeks[i]}>
                  {week.planned} / {week.capacity}{" "}
                  {week.planned > week.capacity && (
                    <TriangleAlert
                      size={13}
                      role="img"
                      aria-label={t("tasks.workload.over")}
                      className="inline"
                    />
                  )}
                </td>
              ))}
              <td>{person.unestimated}</td>
              <td>{person.unscheduled}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
