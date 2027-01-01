import { TASK_QUERY_LIMITS } from "@boilerplate/contracts";
import { Button, Input } from "@boilerplate/ui-common";
import { ArrowLeft, Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { searchTasks, type Task } from "../api";
import { useLatest } from "../hooks/useLatest";
import { useStatusNames } from "../hooks/useStatusNames";

const PAGE = 25;
const NONE: Task[] = [];

type Found = { q: string; rows: Task[]; total: number };

/** Every task the reader may open, across projects. */
export function SearchPage() {
  const { t } = useTranslation();
  const latest = useLatest();
  const [params, setParams] = useSearchParams();
  const [text, setText] = useState(params.get("q") ?? "");
  const [found, setFound] = useState<Found | null>(null);
  const statusName = useStatusNames(found?.rows ?? NONE);
  const load = useCallback(
    (q: string, before: Task[]) =>
      void latest(
        () => searchTasks(q, PAGE, before.length),
        (page) =>
          setFound({ q, rows: [...before, ...page.rows], total: page.total }),
      ),
    [latest],
  );
  // The address holds the query, so a reload or coming back shows its results again.
  const asked = params.get("q");
  useEffect(() => {
    if (asked !== null) load(asked, []);
  }, [asked, load]);

  return (
    <section className="flex flex-col gap-4">
      <Link to="/tasks" className="flex items-center gap-1 text-sm">
        <ArrowLeft size={14} aria-hidden="true" /> {t("tasks.timesheets.back")}
      </Link>
      <h1>{t("tasks.find.title")}</h1>
      <form
        className="flex items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          const q = text.trim();
          if (q === asked) load(q, []);
          else setParams({ q });
        }}
      >
        <Input
          label={t("tasks.find.query")}
          value={text}
          maxLength={TASK_QUERY_LIMITS.length}
          onChange={(event) => setText(event.target.value)}
        />
        <Button type="submit" variant="primary">
          <Search size={14} aria-hidden="true" /> {t("tasks.search")}
        </Button>
      </form>
      <p className="text-sm">{t("tasks.find.help")}</p>
      {found && (
        <>
          <p role="status">{t("tasks.find.count", { count: found.total })}</p>
          <ul className="flex flex-col gap-1">
            {found.rows.map((task) => (
              <li key={task.id} className="card">
                <Link to={`/tasks/${task.taskKey}`}>
                  {task.taskKey} · {task.title}
                </Link>
                <small>
                  {" "}
                  {statusName(task)} · {t(`tasks.priority.${task.priority}`)}
                </small>
              </li>
            ))}
          </ul>
          {found.rows.length < found.total && (
            <Button variant="outline" onClick={() => load(found.q, found.rows)}>
              {t("tasks.find.more")}
            </Button>
          )}
        </>
      )}
    </section>
  );
}
