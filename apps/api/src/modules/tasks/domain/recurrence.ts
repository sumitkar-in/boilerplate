import type { TaskRepeatFrequency } from '@boilerplate/contracts';

const DAY_MS = 86_400_000;
const iso = (date: Date) => date.toISOString().slice(0, 10);

/** The date of occurrence number `n`, counted from the start so that month ends hold. */
export function occurrence(
  startOn: string,
  frequency: TaskRepeatFrequency,
  every: number,
  n: number,
): string {
  const start = new Date(`${startOn}T00:00:00Z`);
  if (frequency !== 'monthly') {
    const days = (frequency === 'weekly' ? 7 : 1) * every * n;
    return iso(new Date(start.getTime() + days * DAY_MS));
  }
  const month = start.getUTCMonth() + every * n;
  const last = new Date(
    Date.UTC(start.getUTCFullYear(), month + 1, 0),
  ).getUTCDate();
  return iso(
    new Date(
      Date.UTC(
        start.getUTCFullYear(),
        month,
        Math.min(start.getUTCDate(), last),
      ),
    ),
  );
}

/** The first occurrence after today. Missed ones are skipped, so nothing floods in after an outage. */
export function upcoming(
  startOn: string,
  frequency: TaskRepeatFrequency,
  every: number,
  runs: number,
  today: string,
): { runs: number; nextOn: string } {
  let n = runs + 1;
  while (occurrence(startOn, frequency, every, n) <= today) n += 1;
  return { runs: n, nextOn: occurrence(startOn, frequency, every, n) };
}

export const addDays = (date: string, days: number) =>
  iso(new Date(new Date(`${date}T00:00:00Z`).getTime() + days * DAY_MS));
