import { useTranslation } from "react-i18next";
import type { RosterRow, Shift } from "../api/attendance";

type Props = { dates: string[]; rows: RosterRow[]; shifts: Shift[] };

/** One row a person, one column a date. */
export function RosterGrid({ dates, rows, shifts }: Props) {
  const { t } = useTranslation();
  const cell = (row: RosterRow, date: string) => {
    const day = row.days.find((p) => p.workDate === date);
    if (day?.off) return t("attendance.statuses.weekly_off");
    return shifts.find((s) => s.id === day?.shiftId)?.name ?? "–";
  };

  return (
    <div className="overflow-x-auto">
      <table className="ui-table">
        <thead>
          <tr>
            <th>{t("attendance.fields.employee")}</th>
            {dates.map((d) => (
              <th key={d}>{d.slice(5)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.employeeId}>
              <td>{row.employeeName}</td>
              {dates.map((d) => (
                <td key={d}>{cell(row, d)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
