import { useBusy } from "../hooks/useBusy";
import type { TaskTimesheetWeek } from "@boilerplate/contracts";
import { Button, Input } from "@boilerplate/ui-common";
import { ArrowLeft } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { getTimesheetWeek, submitTimesheet } from "../api";
import { formatDate } from "../components/format";
import { today } from "../components/format-day";
import { TimesheetEntries } from "../components/TimesheetEntries";
import { TimesheetsToApprove } from "../components/TimesheetsToApprove";
import { useAction } from "../hooks/useAction";
import { useLatest } from "../hooks/useLatest";

export function TimesheetsPage() {
  const { t } = useTranslation();
  const run = useAction();
  const latest = useLatest();
  const { busy, once } = useBusy();
  const [day, setDay] = useState(today);
  const [week, setWeek] = useState<TaskTimesheetWeek | null>(null);
  const reload = useCallback(async () => {
    if (day) await latest(() => getTimesheetWeek(day), setWeek);
  }, [day, latest]);
  useEffect(() => {
    void Promise.resolve().then(reload);
  }, [reload]);

  const state = week?.sheet?.state;
  const open = !state || state === "rejected";

  return (
    <section className="flex flex-col gap-4">
      <Link to="/tasks" className="flex items-center gap-1 text-sm">
        <ArrowLeft size={14} aria-hidden="true" /> {t("tasks.timesheets.back")}
      </Link>
      <h1>{t("tasks.timesheets.title")}</h1>
      <Input
        label={t("tasks.timesheets.week")}
        type="date"
        value={day}
        onChange={(e) => setDay(e.target.value)}
      />
      {week && (
        <div className="card flex flex-col gap-2">
          <p>
            {t("tasks.timesheets.weekOf", {
              date: formatDate(week.weekStart),
            })}
            {state && ` · ${t(`tasks.timesheets.states.${state}`)}`}
          </p>
          {week.entries.length ? (
            <TimesheetEntries entries={week.entries} />
          ) : (
            <p>{t("tasks.timesheets.empty")}</p>
          )}
          {open && week.entries.length > 0 && (
            <Button
              variant="primary"
              disabled={busy}
              onClick={() =>
                void once(() =>
                  run(
                    () => submitTimesheet(week.weekStart),
                    t("tasks.timesheets.sent"),
                  ).then(reload),
                )
              }
            >
              {t("tasks.timesheets.submit")}
            </Button>
          )}
        </div>
      )}
      <TimesheetsToApprove />
    </section>
  );
}
