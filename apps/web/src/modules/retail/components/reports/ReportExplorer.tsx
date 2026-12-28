import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import {
  downloadReport,
  reportTable,
  type ReportQuery,
} from "../../api/reports";
import { ReportBuilder } from "./ReportBuilder";
import { ReportRows } from "./ReportRows";
import { SavedReports } from "./SavedReports";

const day = (d: Date) => d.toLocaleDateString("en-CA");
const FORMATS = ["csv", "xlsx", "pdf"] as const;

/** Build a report over a date range, keep it under a name, and export it. */
export function ReportExplorer() {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [q, setQ] = useState<ReportQuery>(() => {
    const now = new Date();
    return {
      kind: "sales",
      groupBy: "day",
      from: day(new Date(now.getFullYear(), now.getMonth(), 1)),
      to: day(now),
    };
  });
  const load = useCallback(() => reportTable(q), [q]);
  const { data } = useAsyncData(load, t("retail.failed"));
  const { from, to, ...definition } = q;

  return (
    <section
      className="flex flex-col gap-4 rounded-lg border border-[var(--border)] p-4"
      aria-label={t("retail.analytics.title")}
    >
      <h2 className="font-semibold">{t("retail.analytics.title")}</h2>
      <ReportBuilder q={q} onChange={(patch) => setQ({ ...q, ...patch })} />
      <SavedReports
        definition={definition}
        onOpen={(saved) => setQ({ ...saved, from, to })}
      />
      <div className="flex justify-end gap-2">
        {FORMATS.map((f) => (
          <Button
            key={f}
            variant="outline"
            size="sm"
            onClick={() =>
              void downloadReport(q, f).catch((e: unknown) =>
                showToast(
                  e instanceof Error ? e.message : t("retail.failed"),
                  "error",
                ),
              )
            }
          >
            {t(`retail.analytics.export.${f}`)}
          </Button>
        ))}
      </div>
      {data?.columns.some((c) => c.key === "margin") && (
        <p className="text-sm opacity-70">{t("retail.analytics.marginNote")}</p>
      )}
      {data && <ReportRows table={data} />}
    </section>
  );
}
