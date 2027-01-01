import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { useSchedule } from "../../hooks/useSchedule";
import { isoDay, monthRange, span } from "./dates";
import { today } from "../format-day";
import { MonthNav } from "./MonthNav";

/** A month of the project: each task sits on the day it is due. */
export function CalendarView({ projectId }: { projectId: string }) {
  const { t, i18n } = useTranslation();
  const [offset, setOffset] = useState(0);
  const { from, to, first } = monthRange(offset);
  const { rows, truncated } = useSchedule(projectId, from, to);
  const now = today();
  const blanks = (first.getUTCDay() + 6) % 7;
  const days = Array.from({ length: Number(to.slice(8)) }, (_, i) =>
    isoDay(new Date(first.getTime() + i * 86_400_000)),
  );
  const weekday = new Intl.DateTimeFormat(i18n.language, {
    weekday: "short",
    timeZone: "UTC",
  });

  return (
    <section aria-label={t("tasks.view.calendar")} className="flex flex-col gap-2">
      <MonthNav
        label={first.toLocaleDateString(i18n.language, {
          month: "long",
          year: "numeric",
          timeZone: "UTC",
        })}
        onMove={(step) => setOffset((o) => o + step)}
      />
      <div className="grid grid-cols-7 gap-px text-xs">
        {Array.from({ length: 7 }, (_, i) => (
          <strong key={i}>
            {weekday.format(new Date(Date.UTC(2024, 0, 1 + i)))}
          </strong>
        ))}
        {Array.from({ length: blanks }, (_, i) => (
          <span key={`blank-${i}`} />
        ))}
        {days.map((day) => (
          <div
            key={day}
            data-day={day}
            aria-current={day === now ? "date" : undefined}
            className={`min-h-20 rounded border p-1 ${day === now ? "border-[var(--accent)] bg-[var(--accent-bg)]" : "border-[var(--border)]"}`}
          >
            <span className={day === now ? "font-bold" : "opacity-60"}>
              {Number(day.slice(8))}
            </span>
            {rows
              .filter((task) => span(task)?.end === day)
              .map((task) => (
                <Link
                  key={task.id}
                  to={`/tasks/${task.taskKey}`}
                  className={`block truncate ${task.completedAt ? "line-through opacity-60" : ""}`}
                >
                  {task.title}
                </Link>
              ))}
          </div>
        ))}
      </div>
      {truncated && <p className="text-xs">{t("tasks.schedule.truncated")}</p>}
    </section>
  );
}
