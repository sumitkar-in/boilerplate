import { useTranslation } from "react-i18next";
import type { PlanDay, Shift } from "../api/attendance";

type Props = { dates: string[]; plan: PlanDay[]; shifts: Shift[] };

/** One row a person, one column a date. */
export function RosterGrid({ dates, plan, shifts }: Props) {
  const { t } = useTranslation();
  const people = new Map(plan.map((p) => [p.employeeId, p.employeeName]));
  const cell = (employeeId: string, date: string) => {
    const day = plan.find(
      (p) => p.employeeId === employeeId && p.workDate === date,
    );
    if (day?.off) return t("attendance.statuses.weekly_off");
    return shifts.find((s) => s.id === day?.shiftId)?.name ?? "–";
  };

  return (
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
        {[...people].map(([id, name]) => (
          <tr key={id}>
            <td>{name}</td>
            {dates.map((d) => (
              <td key={d}>{cell(id, d)}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
