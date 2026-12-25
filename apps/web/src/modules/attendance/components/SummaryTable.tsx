import { useTranslation } from "react-i18next";
import type { SummaryRow } from "../api/attendance";

const COUNTS = ["present", "halfDay", "absent", "leave", "lateDays"] as const;

export function SummaryTable({ rows }: { rows: SummaryRow[] }) {
  const { t } = useTranslation();
  if (!rows.length) return <p>{t("attendance.noDays")}</p>;
  return (
    <table className="ui-table">
      <thead>
        <tr>
          <th>{t("attendance.fields.employee")}</th>
          {COUNTS.map((k) => (
            <th key={k}>{t(`attendance.summary.${k}`)}</th>
          ))}
          <th>{t("attendance.columns.overtime")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.employeeId}>
            <td>{r.employeeName}</td>
            {COUNTS.map((k) => (
              <td key={k}>{r[k]}</td>
            ))}
            <td>{(r.overtimeMinutes / 60).toFixed(1)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
