import React from 'react';
import { Clock, MapPin, Plus } from 'lucide-react';

export interface CalendarAgendaItem {
  id: string;
  title: string;
  timeLabel: string;
  status?: string;
  location?: string;
  description?: string;
  isMasked?: boolean;
}

export interface CalendarAgendaProps {
  weekdayLabel: string;
  dateLabel: string;
  events: CalendarAgendaItem[];
  emptyLabel?: string;
  maskedLabel?: string;
  ariaLabel?: string;
}

export const CalendarAgenda: React.FC<CalendarAgendaProps> = ({
  weekdayLabel,
  dateLabel,
  events,
  emptyLabel = 'No events on this day.',
  maskedLabel = 'Blocked',
  ariaLabel = 'Selected day events',
}) => (
  <aside
    className="calendar-agenda flex flex-col gap-3 rounded-[2px] border border-[var(--border)] bg-[var(--surface)] p-3"
    aria-label={ariaLabel}
  >
    <div className="calendar-agenda__header flex items-baseline justify-between border-b border-[var(--border)] pb-2">
      <span className="text-xs font-medium text-[var(--text-muted)]">{weekdayLabel}</span>
      <strong className="text-sm font-semibold text-[var(--text-h)]">{dateLabel}</strong>
    </div>
    {events.length === 0 ? (
      <div className="calendar-agenda__empty flex flex-col items-center justify-center gap-1.5 py-6 text-xs text-[var(--text-muted)]">
        <Plus size={18} aria-hidden="true" />
        <p className="m-0">{emptyLabel}</p>
      </div>
    ) : (
      <div className="calendar-agenda__list flex flex-col gap-2">
        {events.map((event) => (
          <article
            key={event.id}
            className={[
              'calendar-agenda-card flex flex-col gap-1 rounded-[2px] border border-[var(--border)] bg-[var(--rail-control)] p-2.5 text-xs',
              event.status ? `calendar-agenda-card--${event.status}` : '',
              event.isMasked ? 'calendar-agenda-card--masked opacity-70' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <strong className="text-sm font-semibold text-[var(--text-h)]">
              {event.isMasked ? maskedLabel : event.title}
            </strong>
            <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
              <Clock size={13} aria-hidden="true" /> {event.timeLabel}
            </span>
            {!event.isMasked && event.location && (
              <span className="inline-flex items-center gap-1 text-[var(--text-muted)]">
                <MapPin size={13} aria-hidden="true" /> {event.location}
              </span>
            )}
            {!event.isMasked && event.description && (
              <p className="m-0 text-[var(--text)]">{event.description}</p>
            )}
          </article>
        ))}
      </div>
    )}
  </aside>
);
