import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Input, Select, useAsyncData } from "@boilerplate/ui-common";
import {
  MEASURES,
  REPORT_GROUPS,
  reportBranches,
  type ReportKind,
  type ReportQuery,
} from "../../api/reports";

/** As many group levels as the screen offers; the server enforces its own limit. */
const LEVELS = [0, 1, 2];

type Props = {
  q: ReportQuery;
  onChange: (patch: Partial<ReportQuery>) => void;
};

/** What to report on: dataset, dates, grouping levels, shown figures and filters. */
export function ReportBuilder({ q, onChange }: Props) {
  const { t } = useTranslation();
  const load = useCallback(() => reportBranches(), []);
  const { data: branches } = useAsyncData(load, t("retail.failed"));
  const groups = q.groupBy.split(",");
  const flexible = q.kind === "sales" || q.kind === "purchases";
  const chosen = q.measures?.split(",") ?? [...MEASURES];

  const option = (g: string) => ({
    value: g,
    label: t(`retail.analytics.cols.${g}`),
  });
  const setGroup = (level: number, value: string) => {
    const next = [...groups];
    next[level] = value;
    onChange({ groupBy: [...new Set(next.filter(Boolean))].join(",") });
  };
  const toggle = (m: string) => {
    const next = chosen.includes(m)
      ? chosen.filter((x) => x !== m)
      : [...chosen, m];
    onChange({ measures: next.join(",") || undefined });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3 [&_.ui-field]:mb-0">
        <Select
          label={t("retail.analytics.report")}
          value={q.kind}
          options={Object.keys(REPORT_GROUPS).map((k) => ({
            value: k,
            label: t(`retail.analytics.kinds.${k}`),
          }))}
          onChange={(e) => {
            const kind = e.target.value as ReportKind;
            onChange({
              kind,
              groupBy: REPORT_GROUPS[kind][0],
              measures: undefined,
              match: undefined,
            });
          }}
        />
        {flexible &&
          LEVELS.filter((i) => i <= groups.length).map((i) => (
            <Select
              key={i}
              label={t(
                i ? "retail.analytics.then" : "retail.analytics.groupBy",
              )}
              value={groups[i] ?? ""}
              options={[
                ...(i ? [{ value: "", label: "-" }] : []),
                ...REPORT_GROUPS[q.kind].map(option),
              ]}
              onChange={(e) => setGroup(i, e.target.value)}
            />
          ))}
        <Input
          type="date"
          label={t("retail.analytics.from")}
          value={q.from}
          onChange={(e) => onChange({ from: e.target.value })}
        />
        <Input
          type="date"
          label={t("retail.analytics.to")}
          value={q.to}
          onChange={(e) => onChange({ to: e.target.value })}
        />
        <Select
          label={t("retail.analytics.cols.branch")}
          value={q.branchId ?? ""}
          options={[
            { value: "", label: t("retail.analytics.allBranches") },
            ...(branches ?? []).map((b) => ({ value: b.id, label: b.name })),
          ]}
          onChange={(e) => onChange({ branchId: e.target.value || undefined })}
        />
        {flexible && (
          <Input
            label={t("retail.analytics.match")}
            value={q.match ?? ""}
            onChange={(e) => onChange({ match: e.target.value || undefined })}
          />
        )}
      </div>
      {flexible && (
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {MEASURES.map((m) => (
            <label key={m} className="flex items-center gap-1">
              <input
                type="checkbox"
                checked={chosen.includes(m)}
                onChange={() => toggle(m)}
              />
              {t(`retail.analytics.cols.${m}`)}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
