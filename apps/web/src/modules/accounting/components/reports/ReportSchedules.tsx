import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Card, Select, useAsyncData } from "@boilerplate/ui-common";
import {
  FORMATS,
  FREQUENCIES,
  listReportSchedules,
  removeReportSchedule,
  saveReportSchedule,
  SCHEDULABLE,
} from "../../api/reportSchedules";
import { useRun } from "../tds/useRun";

/** Reports mailed to the signed-in person after each day, week or month. */
export function ReportSchedules() {
  const { t } = useTranslation();
  const run = useRun();
  const { data, reload } = useAsyncData(
    listReportSchedules,
    t("accounting.loadFailed"),
  );
  const [form, setForm] = useState({
    resource: "trial-balance",
    frequency: "monthly",
    format: "pdf",
  });
  const picker = (
    name: keyof typeof form,
    values: readonly string[],
    label: (v: string) => string,
  ) => (
    <Select
      label={t(`accounting.schedules.${name}`)}
      value={form[name]}
      options={values.map((v) => ({ value: v, label: label(v) }))}
      onChange={(e) => setForm((f) => ({ ...f, [name]: e.target.value }))}
    />
  );
  const act = async (work: () => Promise<unknown>) => {
    if (await run(work)) await reload();
  };
  const report = (v: string) => t(`accounting.schedules.reports.${v}`);

  return (
    <Card title={t("accounting.schedules.title")}>
      <div className="flex flex-col gap-3 text-sm">
        <div className="flex flex-wrap items-end gap-3">
          {picker("resource", SCHEDULABLE, report)}
          {picker("frequency", FREQUENCIES, (v) =>
            t(`accounting.schedules.every.${v}`),
          )}
          {picker("format", FORMATS, (v) => v.toUpperCase())}
          <Button
            variant="outline"
            onClick={() => void act(() => saveReportSchedule(form))}
          >
            {t("accounting.schedules.add")}
          </Button>
        </div>
        {data?.map((s) => (
          <div key={s.id} className="flex flex-wrap items-center gap-2">
            <span>
              {report(s.resource)} ·{" "}
              {t(`accounting.schedules.every.${s.frequency}`)} ·{" "}
              {s.format.toUpperCase()}
              {s.lastError ? ` · ${s.lastError}` : ""}
            </span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => void act(() => removeReportSchedule(s.id))}
            >
              {t("accounting.schedules.remove")}
            </Button>
          </div>
        ))}
      </div>
    </Card>
  );
}
