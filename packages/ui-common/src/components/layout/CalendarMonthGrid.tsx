import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '../Button';

export interface CalendarGridEvent {
  id: string;
  title: string;
  status?: string;
  color?: string | null;
  isMasked?: boolean;
}

export interface CalendarGridDay {
  key: string;
  date: Date;
  dayNumber: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  events: CalendarGridEvent[];
}

export interface CalendarMonthGridProps {
  monthLabel: string;
  subtitle?: string;
  weekdayLabels: string[];
  days: CalendarGridDay[];
  selectedKey: string;
  todayLabel?: string;
  maskedLabel?: string;
  prevLabel?: string;
  nextLabel?: string;
  onSelectDate: (date: Date) => void;
  onPrevMonth: () => void;
  onToday: () => void;
  onNextMonth: () => void;
}

export const CalendarMonthGrid: React.FC<CalendarMonthGridProps> = ({
  monthLabel,
  subtitle = 'Calendar view',
  weekdayLabels,
  days,
  selectedKey,
  todayLabel = 'Today',
  maskedLabel = 'Blocked',
  prevLabel = 'Previous month',
  nextLabel = 'Next month',
  onSelectDate,
  onPrevMonth,
  onToday,
  onNextMonth,
}) => (
  <div className="flex flex-col gap-3">
    <div className="calendar-toolbar flex flex-wrap items-center justify-between gap-3">
      <div>
        <p className="text-xs text-[var(--text-muted)] m-0">{subtitle}</p>
        <h2 className="text-base font-semibold text-[var(--text-h)] m-0">{monthLabel}</h2>
      </div>
      <div className="calendar-toolbar__actions flex items-center gap-1.5">
        <Button variant="ghost" size="sm" onClick={onPrevMonth} aria-label={prevLabel}>
          <ChevronLeft size={16} className="rtl:rotate-180" aria-hidden="true" />
        </Button>
        <Button variant="outline" size="sm" onClick={onToday}>
          {todayLabel}
        </Button>
        <Button variant="ghost" size="sm" onClick={onNextMonth} aria-label={nextLabel}>
          <ChevronRight size={16} className="rtl:rotate-180" aria-hidden="true" />
        </Button>
      </div>
    </div>

    <div
      className="calendar-month-grid grid grid-cols-7 gap-1"
      role="grid"
      aria-label={monthLabel}
    >
      {weekdayLabels.map((day) => (
        <div
          key={day}
          className="calendar-weekday text-center text-xs font-semibold text-[var(--text-muted)] py-1"
          role="columnheader"
        >
          {day}
        </div>
      ))}
      {days.map((day) => (
        <button
          key={day.key}
          type="button"
          className={[
            'calendar-day flex flex-col items-start gap-1 rounded-md border border-[var(--border)] p-1.5 min-h-[72px] text-start transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]',
            day.isCurrentMonth ? 'bg-[var(--surface)]' : 'calendar-day--muted opacity-50 bg-[var(--rail-control)]',
            day.isToday ? 'calendar-day--today border-[var(--accent)]' : '',
            day.key === selectedKey ? 'calendar-day--selected ring-2 ring-[var(--ring)]' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          onClick={() => onSelectDate(day.date)}
          role="gridcell"
          aria-selected={day.key === selectedKey}
        >
          <span className="calendar-day__number text-xs font-semibold text-[var(--text-h)]">
            {day.dayNumber}
          </span>
          <span className="calendar-day__events flex flex-col gap-0.5 w-full">
            {day.events.slice(0, 3).map((event) => (
              <span
                key={event.id}
                className={[
                  'calendar-event-chip truncate rounded px-1 py-0.5 text-[11px] bg-[var(--accent-bg)] text-[var(--accent)] border-s-2 border-[var(--accent)]',
                  event.status ? `calendar-event-chip--${event.status}` : '',
                  event.isMasked ? 'calendar-event-chip--masked opacity-70' : '',
                ]
                  .filter(Boolean)
                  .join(' ')}
                style={event.color ? { borderInlineStartColor: event.color } : undefined}
              >
                {event.isMasked ? maskedLabel : event.title}
              </span>
            ))}
            {day.events.length > 3 && (
              <span className="calendar-event-more text-[10px] text-[var(--text-muted)]">
                +{day.events.length - 3} more
              </span>
            )}
          </span>
        </button>
      ))}
    </div>
  </div>
);
