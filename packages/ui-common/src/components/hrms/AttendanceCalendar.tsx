import React from 'react';
import { Card } from "../FeedbackContainers";
import { StatusPill, type StatusTone } from "../StatusIndicators";

export type AttendanceDayStatus = 'present' | 'absent' | 'leave' | 'holiday' | 'half_day';

const DAY_TONE: Record<AttendanceDayStatus, StatusTone> = {
  present: 'success',
  absent: 'danger',
  leave: 'warning',
  holiday: 'info',
  half_day: 'warning',
};

export interface AttendanceDay {
  date: string;
  status: AttendanceDayStatus;
}

export interface AttendanceCalendarProps {
  monthLabel: string;
  days: AttendanceDay[];
  onSelectDay?: (day: AttendanceDay) => void;
}

export const AttendanceCalendar: React.FC<AttendanceCalendarProps> = ({
  monthLabel,
  days,
  onSelectDay,
}) => {

  return (
    <Card title={`Attendance: ${monthLabel}`}>
      <div className="grid grid-cols-7 gap-2">
        {days.map((day) => (
          <button
            key={day.date}
            type="button"
            onClick={() => onSelectDay?.(day)}
            className="p-2 rounded border border-[var(--border)] flex flex-col items-start gap-1 text-xs hover:border-[var(--accent,#0ea5e9)]"
          >
            <span className="font-mono opacity-75">{day.date.slice(-2)}</span>
            <StatusPill
              label={day.status}
              tone={DAY_TONE[day.status]}
              dot={false}
            />
          </button>
        ))}
      </div>
    </Card>
  );
};
