import React from 'react';
import { Badge } from "../StatusIndicators";
import { Card } from "../FeedbackContainers";

export interface ShiftRosterRow {
  employeeId: string;
  employeeName: string;
  shifts: Record<string, string>;
}

export interface ShiftRosterProps {
  dates: string[];
  rows: ShiftRosterRow[];
  onAssignShift?: (employeeId: string, date: string) => void;
}

export const ShiftRoster: React.FC<ShiftRosterProps> = ({
  dates,
  rows,
  onAssignShift,
}) => {

  return (
    <Card title={'Shift roster'}>
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--border)] uppercase opacity-70">
              <th className="py-2 px-2 text-start">{'Employee'}</th>
              {dates.map((d) => (
                <th key={d} className="py-2 px-2 text-center">{d}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.employeeId} className="border-b border-[var(--border)]">
                <td className="py-2 px-2 font-medium">{row.employeeName}</td>
                {dates.map((d) => (
                  <td key={d} className="py-2 px-2 text-center">
                    <button
                      type="button"
                      onClick={() => onAssignShift?.(row.employeeId, d)}
                      className="hover:opacity-80"
                    >
                      <Badge tone={row.shifts[d] ? 'info' : 'neutral'}>
                        {row.shifts[d] ?? '—'}
                      </Badge>
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
};
