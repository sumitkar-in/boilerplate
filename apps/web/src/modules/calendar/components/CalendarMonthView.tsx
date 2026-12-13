import {
  CalendarAgenda,
  CalendarMonthGrid,
  type CalendarGridDay,
} from "@boilerplate/ui-common";
import type { CalendarEvent } from "../api";
import {
  DEFAULT_CALENDAR_DATE_SETTINGS,
  eventTouchesTenantDate,
  formatFloatingDate,
  formatTenantTime,
  getMonthRange,
  getWeekdayLabels,
  toDateKey,
  type CalendarDateSettings,
} from "./calendarDates";

export function CalendarMonthView({
  events,
  month,
  selectedDate,
  onMonthChange,
  onSelectedDateChange,
  dateSettings = DEFAULT_CALENDAR_DATE_SETTINGS,
}: {
  events: CalendarEvent[];
  month: Date;
  selectedDate: Date;
  onMonthChange: (date: Date) => void;
  onSelectedDateChange: (date: Date) => void;
  dateSettings?: CalendarDateSettings;
}) {
  const days = buildCalendarDays(month, events, dateSettings);
  const weekdayLabels = getWeekdayLabels(
    dateSettings.weekStartsOn,
    dateSettings.locale,
  );
  const selectedKey = toDateKey(selectedDate);
  const selectedEvents = events
    .filter((event) =>
      eventTouchesTenantDate(event, selectedDate, dateSettings),
    )
    .sort(
      (a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
    );

  function shiftMonth(delta: number) {
    onMonthChange(new Date(month.getFullYear(), month.getMonth() + delta, 1));
  }

  return (
    <section className="calendar-shell" aria-label="Calendar month view">
      <div className="calendar-layout">
        <CalendarMonthGrid
          monthLabel={formatFloatingDate(month, dateSettings, {
            month: "long",
            year: "numeric",
          })}
          weekdayLabels={weekdayLabels}
          days={days}
          selectedKey={selectedKey}
          onSelectDate={onSelectedDateChange}
          onPrevMonth={() => shiftMonth(-1)}
          onToday={() => onMonthChange(new Date())}
          onNextMonth={() => shiftMonth(1)}
        />
        <CalendarAgenda
          weekdayLabel={formatFloatingDate(selectedDate, dateSettings, {
            weekday: "short",
          })}
          dateLabel={formatFloatingDate(selectedDate, dateSettings, {
            month: "short",
            day: "numeric",
          })}
          events={selectedEvents.map((event) => ({
            id: event.id,
            title: event.title,
            timeLabel: formatEventTime(event, dateSettings),
            status: event.status,
            location: event.location ?? undefined,
            description: event.description ?? undefined,
            isMasked: event.isMasked,
          }))}
        />
      </div>
    </section>
  );
}

function buildCalendarDays(
  month: Date,
  events: CalendarEvent[],
  dateSettings: CalendarDateSettings,
): CalendarGridDay[] {
  const { from } = getMonthRange(month, dateSettings.weekStartsOn);
  const todayKey = toDateKey(new Date());

  return Array.from({ length: 42 }, (_, index) => {
    const date = new Date(from);
    date.setDate(from.getDate() + index);
    const key = toDateKey(date);
    return {
      date,
      key,
      dayNumber: date.getDate(),
      isCurrentMonth: date.getMonth() === month.getMonth(),
      isToday: key === todayKey,
      events: events
        .filter((event) => eventTouchesTenantDate(event, date, dateSettings))
        .sort(
          (a, b) =>
            new Date(a.startAt).getTime() - new Date(b.startAt).getTime(),
        )
        .map((event) => ({
          id: event.id,
          title: event.title,
          status: event.status,
          color: event.color,
          isMasked: event.isMasked,
        })),
    };
  });
}

function formatEventTime(
  event: CalendarEvent,
  dateSettings: CalendarDateSettings,
) {
  if (event.allDay) return "All day";
  return `${formatTenantTime(event.startAt, dateSettings)} - ${formatTenantTime(event.endAt, dateSettings)}`;
}
