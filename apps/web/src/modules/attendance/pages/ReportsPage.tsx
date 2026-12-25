import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAsyncData, type ServerTableQuery } from "@boilerplate/ui-common";
import { departments, summary, today } from "../api/attendance";
import { ServerListPage } from "../../../core/components/ServerListPage";
import { summaryColumns } from "../columns";
import { MonthPicker } from "../components/MonthPicker";
import { monthRange } from "../month";

const STATES = ["in", "out", "leave", "not_in"] as const;

/** Today at a glance, then the month by person or by department. */
export function ReportsPage() {
  const { t } = useTranslation();
  const [offset, setOffset] = useState(0);
  const [departmentId, setDepartment] = useState("");
  const { from, to, label } = monthRange(offset);
  const failed = t("attendance.failed");
  const now = useAsyncData(today, failed);
  const load = useCallback(
    (q: ServerTableQuery) => summary(from, to, departmentId, q),
    [from, to, departmentId],
  );
  const teams = useAsyncData(departments, failed);

  return (
    <>
      <p>
        {STATES.map(
          (state) =>
            `${t(`attendance.states.${state}`)}: ${now.data?.people.filter((p) => p.state === state).length ?? 0}`,
        ).join(" · ")}
      </p>
      <MonthPicker label={label} onStep={(by) => setOffset((n) => n + by)} />
      <select
        className="ui-input"
        aria-label={t("attendance.kinds.department")}
        value={departmentId}
        onChange={(e) => setDepartment(e.target.value)}
      >
        <option value="">{t("attendance.allDepartments")}</option>
        {teams.data?.map((d) => (
          <option key={d.id} value={d.id}>
            {d.name}
          </option>
        ))}
      </select>
      <ServerListPage
        key={`${from}:${departmentId}`}
        title={t("attendance.tabs.reports")}
        emptyMessage={t("attendance.noDays")}
        searchPlaceholder={t("attendance.searchPeople")}
        loadFailed={failed}
        load={load}
        columns={summaryColumns(t)}
        rowKey={(r) => r.employeeId}
      />
    </>
  );
}
