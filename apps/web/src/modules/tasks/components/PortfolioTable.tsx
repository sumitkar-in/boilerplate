import type { TaskPortfolioProject } from "@boilerplate/contracts";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";

export function PortfolioTable({
  projects,
}: {
  projects: TaskPortfolioProject[];
}) {
  const { t } = useTranslation();
  if (!projects.length) return <p>{t("tasks.portfolio.noProjects")}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr>
            <th scope="col">{t("tasks.portfolio.project")}</th>
            <th scope="col">{t("tasks.health.label")}</th>
            <th scope="col">{t("tasks.portfolio.done")}</th>
            <th scope="col">{t("tasks.reports.overdue")}</th>
          </tr>
        </thead>
        <tbody>
          {projects.map((project) => (
            <tr key={project.id}>
              <th scope="row">
                <Link to={`/tasks?project=${project.id}`}>{project.name}</Link>
              </th>
              <td>
                {project.health ? t(`tasks.health.${project.health}`) : "—"}
              </td>
              <td>
                {project.done} / {project.total}
              </td>
              <td>{project.overdue}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
