import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { listTasks } from "../api";
import type { Task, TaskListParams } from "../api/types";
import { useLatest } from "../hooks/useLatest";

const SHOWN = 5;

/** One count and the first few tasks behind it. */
export function DashboardPanel({
  title,
  params,
}: {
  title: string;
  params: TaskListParams;
}) {
  const { t } = useTranslation();
  const latest = useLatest();
  const [data, setData] = useState<{ rows: Task[]; total: number } | null>(
    null,
  );
  const key = JSON.stringify(params);
  useEffect(() => {
    void latest(() => listTasks({ ...JSON.parse(key), limit: SHOWN }), setData);
  }, [key, latest]);

  return (
    <div className="metric-card" aria-label={title} role="group">
      <span className="metric-label">{title}</span>
      <span className="metric-value">{data?.total ?? "–"}</span>
      <ul className="text-sm">
        {data?.rows.map((task) => (
          <li key={task.id}>
            <Link to={`/tasks/${task.taskKey}`}>
              {task.taskKey} {task.title}
            </Link>
          </li>
        ))}
      </ul>
      {data && !data.total && <small>{t("tasks.widgets.empty")}</small>}
    </div>
  );
}
