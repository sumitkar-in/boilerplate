import React from 'react';
import { CalendarDays } from 'lucide-react';
import { Card } from '../FeedbackContainers';
import { StatusPill } from '../StatusIndicators';

export interface HolidayItem {
  id: string;
  date: string;
  name: string;
  optional?: boolean;
}

export interface HolidayListCardProps {
  title?: string;
  holidays: HolidayItem[];
}

export const HolidayListCard: React.FC<HolidayListCardProps> = ({
  title = 'Holidays',
  holidays,
}) => (
  <Card title={title}>
    <ul className="flex flex-col gap-2 m-0 p-0 list-none text-sm">
      {holidays.map((h) => (
        <li
          key={h.id}
          className="flex items-center justify-between gap-3 rounded-md border border-[var(--border)] px-3 py-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <CalendarDays size={15} className="text-[var(--accent)] shrink-0" aria-hidden="true" />
            <span className="font-medium truncate">{h.name}</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-xs text-[var(--text-muted)]">{h.date}</span>
            <StatusPill
              label={h.optional ? 'Optional' : 'Mandatory'}
              tone={h.optional ? 'neutral' : 'info'}
              dot={false}
            />
          </div>
        </li>
      ))}
    </ul>
  </Card>
);
