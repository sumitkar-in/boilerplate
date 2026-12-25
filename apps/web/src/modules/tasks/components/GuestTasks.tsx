import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { listProjects, listTasks, type Task, type TaskProject } from "../api";
import { useAction } from "../hooks/useAction";

/** What a guest sees: the tasks of the projects they were added to, and nothing to set up. */
export function GuestTasks() {
  const { t } = useTranslation();
  const run = useAction();
  const [projects, setProjects] = useState<TaskProject[]>([]);
  const [tasks, setTasks] = useState<Task[] | null>(null);

  useEffect(() => {
    void run(async () => {
      setProjects(await listProjects());
      setTasks((await listTasks({ limit: 100, offset: 0 })).rows);
    });
  }, [run]);

  if (!tasks) return <section aria-busy="true" />;
  return (
    <section className="flex flex-col gap-3">
      <h1>{t("tasks.guest.title")}</h1>
      {!tasks.length && <p>{t("tasks.guest.empty")}</p>}
      {projects.map((project) => {
        const own = tasks.filter((task) => task.projectId === project.id);
        if (!own.length) return null;
        return (
          <section key={project.id} className="card" aria-label={project.name}>
            <h2>{project.name}</h2>
            {own.map((task) => (
              <p key={task.id}>
                <Link to={`/tasks/${task.taskKey}`}>
                  {task.taskKey} {task.title}
                </Link>
              </p>
            ))}
          </section>
        );
      })}
    </section>
  );
}
