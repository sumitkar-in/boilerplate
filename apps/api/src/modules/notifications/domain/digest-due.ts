const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** The date, hour and weekday (1 is Monday) on the wall in a time zone. */
export function wallClock(at: Date, timeZone?: string) {
  const read = (zone: string) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      hourCycle: 'h23',
      weekday: 'short',
    }).formatToParts(at);
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = read(timeZone || 'UTC');
  } catch {
    // A time zone nobody can read must not stop the company's digests.
    parts = read('UTC');
  }
  const part = (type: string) => parts.find((p) => p.type === type)!.value;
  return {
    date: `${part('year')}-${part('month')}-${part('day')}`,
    hour: Number(part('hour')),
    weekday: WEEKDAYS.indexOf(part('weekday')) + 1,
  };
}

/** From the set hour on, so an hour the worker was down does not lose the day. */
export const isDue = (
  frequency: string,
  now: { hour: number; weekday: number },
  when: { digestHour: number; digestWeekday: number },
) =>
  now.hour >= when.digestHour &&
  (frequency === 'daily' || now.weekday === when.digestWeekday);
