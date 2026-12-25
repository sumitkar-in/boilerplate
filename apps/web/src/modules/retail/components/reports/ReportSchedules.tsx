import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Trash2 } from "lucide-react";
import { Button, Select, useAsyncData, useToast } from "@boilerplate/ui-common";
import {
  FREQUENCIES,
  reportSchedules,
  scheduleReport,
  unscheduleReport,
  type ReportFormat,
  type ReportSchedule,
} from "../../api/reports";

const FORMATS: ReportFormat[] = ["pdf", "xlsx", "csv"];

/** Has the picked saved report emailed to me, and lists what I already receive. */
export function ReportSchedules({ reportId }: { reportId: string }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [frequency, setFrequency] =
    useState<ReportSchedule["frequency"]>("weekly");
  const [format, setFormat] = useState<ReportFormat>("pdf");
  const load = useCallback(() => reportSchedules(), []);
  const { data, reload } = useAsyncData(load, t("retail.failed"));
  const run = (work: () => Promise<unknown>) =>
    void work()
      .then(reload)
      .catch((e: unknown) =>
        showToast(e instanceof Error ? e.message : t("retail.failed"), "error"),
      );
  const label = (key: string) => t(`retail.analytics.schedule.${key}`);

  return (
    <div className="flex w-full flex-col gap-2">
      {reportId && (
        <div className="flex flex-wrap items-end gap-2">
          <Select
            label={label("frequency")}
            value={frequency}
            options={FREQUENCIES.map((f) => ({ value: f, label: label(f) }))}
            onChange={(e) =>
              setFrequency(e.target.value as ReportSchedule["frequency"])
            }
          />
          <Select
            label={label("format")}
            value={format}
            options={FORMATS.map((f) => ({
              value: f,
              label: t(`retail.analytics.export.${f}`),
            }))}
            onChange={(e) => setFormat(e.target.value as ReportFormat)}
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              run(() => scheduleReport({ reportId, frequency, format }))
            }
          >
            {label("add")}
          </Button>
          <p className="w-full text-xs opacity-70">{label("hint")}</p>
        </div>
      )}
      {data?.map((s) => (
        <div key={s.id} className="flex items-center gap-2 text-sm">
          <span>
            {s.reportName}: {label(s.frequency)},{" "}
            {t(`retail.analytics.export.${s.format}`)}
          </span>
          {s.lastError && (
            <span className="opacity-70">
              {t("retail.analytics.schedule.failed", { error: s.lastError })}
            </span>
          )}
          <Button
            variant="outline"
            size="sm"
            aria-label={label("remove")}
            onClick={() => run(() => unscheduleReport(s.id))}
          >
            <Trash2 size={14} />
          </Button>
        </div>
      ))}
    </div>
  );
}
