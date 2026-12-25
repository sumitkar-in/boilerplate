import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { AdvancedDataTable, useAsyncData } from "@boilerplate/ui-common";
import { getRunSummary, type RunSummary as Summary } from "../api/payroll";
import { col } from "./col";
import { RunBreakdown } from "./RunBreakdown";
import { money } from "./money";

type Row = Summary["components"][number];

/** Totals by component (the statutory summary) and whether the run ties out. */
export function RunSummary({
  runId,
  currency,
}: {
  runId: string;
  currency: string;
}) {
  const { t, i18n } = useTranslation();
  const { data } = useAsyncData(
    useCallback(() => getRunSummary(runId), [runId]),
    t("payroll.loadFailed"),
  );
  if (!data) return null;
  const columns = [
    col<Row>("code", t("payroll.code"), (r) => r.code),
    col<Row>("name", t("payroll.name"), (r) => r.name),
    col<Row>("kind", t("payroll.kind"), (r) => r.kind),
    col<Row>("people", t("payroll.runs.people"), (r) => String(r.people)),
    col<Row>("amount", t("payroll.runs.amount"), (r) =>
      money(r.amount, currency, i18n.language),
    ),
  ];
  return (
    <div className="mb-4">
      <p>
        {t(
          data.tieOut.balanced
            ? "payroll.runs.tiesOut"
            : "payroll.runs.outOfBalance",
        )}
      </p>
      <AdvancedDataTable<Row>
        data={data.components}
        columns={columns}
        rowKey={(r) => r.code}
        emptyMessage={t("payroll.runs.empty")}
      />
      <RunBreakdown
        byDepartment={data.byDepartment}
        byBranch={data.byBranch}
        currency={currency}
      />
    </div>
  );
}
