import { useTranslation } from "react-i18next";
import { AdvancedDataTable } from "@boilerplate/ui-common";
import type { HrHistory, HrPayrollEntry } from "../api/people";
import { col } from "./col";
import { describeChanges } from "./describeChanges";
import type { PlacementOptions } from "./usePlacementOptions";

/** The employment-event log and the payroll-status history of one employee. */
export function HistoryTables({
  history,
  payroll,
  options,
}: {
  history: HrHistory[];
  payroll: HrPayrollEntry[];
  options: PlacementOptions | null;
}) {
  const { t } = useTranslation();
  return (
    <>
      <h3>{t("people.history.title")}</h3>
      <AdvancedDataTable<HrHistory>
        data={history}
        rowKey={(r) => r.id}
        emptyMessage={t("people.history.empty")}
        columns={[
          col("date", t("people.history.date"), (r: HrHistory) => r.eventDate),
          col("event", t("people.history.event"), (r: HrHistory) =>
            t(`people.history.events.${r.event}`),
          ),
          col("details", t("people.history.details"), (r: HrHistory) =>
            r.changes ? describeChanges(r.changes, options, t) : "",
          ),
        ]}
      />
      <h3>{t("people.payroll.title")}</h3>
      <AdvancedDataTable<HrPayrollEntry>
        data={payroll}
        rowKey={(r) => r.id}
        emptyMessage={t("people.payroll.empty")}
        columns={[
          col(
            "month",
            t("people.payroll.month"),
            (r: HrPayrollEntry) => r.effectiveMonth,
          ),
          col("status", t("people.profiles.status"), (r: HrPayrollEntry) =>
            t(`people.payrollStatuses.${r.status}`),
          ),
          col(
            "remarks",
            t("people.payroll.remarks"),
            (r: HrPayrollEntry) => r.remarks ?? "",
          ),
        ]}
      />
    </>
  );
}
