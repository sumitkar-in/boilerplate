import { useTranslation } from "react-i18next";
import type { Day } from "../api/attendance";

const clock = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleTimeString(undefined, {
        hour: "2-digit",
        minute: "2-digit",
      })
    : "–";
const hours = (minutes: number) =>
  `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, "0")}`;

const COLUMNS = ["date", "status", "in", "out", "worked", "late", "overtime"];

/** Attendance days, newest first. */
export function DaysTable({ days }: { days: Day[] }) {
  const { t } = useTranslation();
  const named = days.some((d) => d.employeeName);
  if (!days.length) return <p>{t("attendance.noDays")}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="ui-table">
        <thead>
          <tr>
            {named && <th>{t("attendance.fields.employee")}</th>}
            {COLUMNS.map((c) => (
              <th key={c}>{t(`attendance.columns.${c}`)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...days].reverse().map((d) => (
            <tr key={`${d.employeeId}:${d.workDate}`}>
              {named && <td>{d.employeeName}</td>}
              <td>{d.workDate}</td>
              <td>{t(`attendance.statuses.${d.status}`)}</td>
              <td>{clock(d.firstIn)}</td>
              <td>{clock(d.lastOut)}</td>
              <td>{hours(d.workedMinutes)}</td>
              <td>{hours(d.lateMinutes)}</td>
              <td>{hours(d.overtimeMinutes)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
