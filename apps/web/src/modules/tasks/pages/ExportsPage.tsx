import { useConfirm } from "../hooks/useConfirm";
import type { TaskExportSchedule } from "@boilerplate/contracts";
import { ArrowLeft, Download, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import {
  downloadExportRun,
  listExportSchedules,
  listProjects,
  removeExportSchedule,
} from "../api";
import type { TaskProject } from "../api/types";
import { ExportForm } from "../components/ExportForm";
import { saveBlob } from "../components/format";
import { useAction } from "../hooks/useAction";

/** Your own regular exports and the files they made. */
export function ExportsPage() {
  const { t } = useTranslation();
  const run = useAction();
  const { ask, dialog } = useConfirm();
  const [schedules, setSchedules] = useState<TaskExportSchedule[]>([]);
  const [projects, setProjects] = useState<TaskProject[]>([]);
  const load = useCallback(async () => {
    await run(async () => setSchedules(await listExportSchedules()));
  }, [run]);
  useEffect(() => {
    void Promise.resolve().then(load);
    void run(async () => setProjects(await listProjects()));
  }, [load, run]);

  return (
    <section className="flex flex-col gap-4">
      <Link to="/tasks" className="flex items-center gap-1 text-sm">
        <ArrowLeft size={14} aria-hidden="true" /> {t("tasks.timesheets.back")}
      </Link>
      <h1>{t("tasks.exports.title")}</h1>
      {dialog}
      <p className="text-sm">{t("tasks.exports.help")}</p>
      <ExportForm projects={projects} onAdded={() => void load()} />
      {!schedules.length && <p>{t("tasks.exports.none")}</p>}
      {schedules.map((schedule) => {
        const name = `${schedule.projectName ?? t("tasks.exports.allProjects")} · ${schedule.format.toUpperCase()} · ${t(`tasks.exports.${schedule.frequency}`)}`;
        return (
          <article key={schedule.id} className="card flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <h2>{name}</h2>
              <button
                type="button"
                aria-label={`${t("tasks.delete")}: ${name}`}
                onClick={() =>
                  ask(t("tasks.confirm.export", { name }), () =>
                    run(() => removeExportSchedule(schedule.id)).then(load),
                  )
                }
              >
                <X size={14} aria-hidden="true" />
              </button>
            </div>
            <small>{t("tasks.exports.next", { date: schedule.nextOn })}</small>
            <ul>
              {schedule.runs.map((made) => (
                <li key={made.id} className="flex items-center gap-2 text-sm">
                  <span>{new Date(made.createdAt).toLocaleString()}</span>
                  {made.error ? (
                    <span role="alert">{made.error}</span>
                  ) : (
                    <>
                      <span>
                        {t("tasks.exports.rows", { count: made.rowCount })}
                      </span>
                      <button
                        type="button"
                        className="flex items-center gap-1"
                        onClick={() =>
                          void run(async () =>
                            saveBlob(
                              await downloadExportRun(made.id),
                              `tasks.${schedule.format}`,
                            ),
                          )
                        }
                      >
                        <Download size={13} aria-hidden="true" />
                        {t("tasks.exports.download")}
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </article>
        );
      })}
    </section>
  );
}
