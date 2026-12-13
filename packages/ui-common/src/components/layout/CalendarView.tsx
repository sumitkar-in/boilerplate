import React from 'react';
import { Badge } from "../StatusIndicators";
import { Card } from "../FeedbackContainers";

export interface CalendarEventItem {
  id: string;
  date: string;
  title: string;
  memberName?: string;
}

export interface CalendarProps {
  monthLabel: string;
  days: string[];
  events: CalendarEventItem[];
  onSelectEvent?: (event: CalendarEventItem) => void;
}

export const Calendar: React.FC<CalendarProps> = ({
  monthLabel,
  days,
  events,
  onSelectEvent,
}) => (
  <Card title={monthLabel}>
    <div className="grid grid-cols-7 gap-2">
      {days.map((day) => {
        const dayEvents = events.filter((e) => e.date === day);
        return (
          <div key={day} className="min-h-20 p-1.5 rounded border border-[var(--border)] flex flex-col gap-1">
            <span className="text-[11px] font-mono opacity-65">{day.slice(-2)}</span>
            {dayEvents.map((ev) => (
              <button
                key={ev.id}
                type="button"
                onClick={() => onSelectEvent?.(ev)}
                className="text-start text-[11px] px-1.5 py-0.5 rounded bg-sky-500/15 truncate"
              >
                {ev.title}
              </button>
            ))}
          </div>
        );
      })}
    </div>
  </Card>
);

export interface TeamCalendarProps {
  title?: string;
  members: string[];
  dates: string[];
  events: CalendarEventItem[];
}

export const TeamCalendar: React.FC<TeamCalendarProps> = ({
  title,
  members,
  dates,
  events,
}) => {

  return (
    <Card title={title ?? 'Team calendar'}>
      <div className="overflow-x-auto">
        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-b border-[var(--border)]">
              <th className="py-2 px-2 text-start">{'Member'}</th>
              {dates.map((d) => (
                <th key={d} className="py-2 px-2 text-center">{d.slice(-5)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {members.map((member) => (
              <tr key={member} className="border-b border-[var(--border)]">
                <td className="py-2 px-2 font-medium">{member}</td>
                {dates.map((d) => {
                  const ev = events.find((e) => e.memberName === member && e.date === d);
                  return (
                    <td key={d} className="py-2 px-2 text-center">
                      {ev ? <Badge tone="info">{ev.title}</Badge> : '—'}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
};
