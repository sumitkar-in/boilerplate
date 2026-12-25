import type { Segment } from './shift';

const DAY = 24 * 60;

/** The shift on each date of a cycle. `offset` starts someone partway through it. */
export function rotate(
  pattern: (string | null)[],
  dates: string[],
  offset: number,
): { date: string; shiftId: string | null }[] {
  return dates.map((date, i) => ({
    date,
    shiftId: pattern[(i + offset) % pattern.length],
  }));
}

/** Whether a shift still runs when the next day's one starts. */
export function overlapsNext(today: Segment[], tomorrow: Segment[]): boolean {
  return today[today.length - 1].end > tomorrow[0].start + DAY;
}
