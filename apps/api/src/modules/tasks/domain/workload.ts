import { TASK_WORKLOAD_SPAN_DAYS } from '@boilerplate/contracts';

const DAY = 86_400_000;
export const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY).toISOString().slice(0, 10);

export type LoadTask = {
  assigneeIds: string[];
  start: string | null;
  due: string | null;
  estimateMinutes: number | null;
};

export type LoadInput = {
  weeks: string[];
  today: string;
  people: string[];
  tasks: LoadTask[];
  hoursPerDay: number;
  /** How much of a day a person can work: 0 on a day off, a fraction on part leave. */
  available: (person: string, date: string) => number;
};

const round = (hours: number) => Math.round(hours * 10) / 10;

/** Hours open work asks of each person each week, against the hours they have. */
export function workload(input: LoadInput) {
  const { weeks, today, people, tasks, hoursPerDay, available } = input;
  const first = weeks[0];
  const weekOf = (date: string) =>
    Math.floor((Date.parse(date) - Date.parse(first)) / (7 * DAY));
  const result = new Map(
    people.map((id) => [
      id,
      {
        weeks: weeks.map((start) => ({
          capacity: round(
            Array.from({ length: 7 }, (_, i) =>
              available(id, addDays(start, i)),
            ).reduce((a, b) => a + b, 0) * hoursPerDay,
          ),
          planned: 0,
        })),
        unestimated: 0,
        unscheduled: 0,
      },
    ]),
  );
  for (const task of tasks) {
    const assigned = task.assigneeIds.filter((id) => result.has(id));
    for (const id of assigned) {
      const person = result.get(id)!;
      if (!task.start && !task.due) person.unscheduled += 1;
      else if (task.estimateMinutes === null) person.unestimated += 1;
      else
        spread(id, task, task.estimateMinutes / 60 / task.assigneeIds.length);
    }
  }
  function spread(id: string, task: LoadTask, hours: number) {
    // What is not finished is still to do: nothing is planned in the past.
    let end = task.due ?? task.start!;
    if (end < today) end = today;
    let start = task.start ?? end;
    if (start < today) start = today;
    if (start > end) start = end;
    const floor = addDays(end, -TASK_WORKLOAD_SPAN_DAYS);
    if (start < floor) start = floor;
    const days: [string, number][] = [];
    for (let date = start; date <= end; date = addDays(date, 1))
      days.push([date, available(id, date)]);
    let total = days.reduce((sum, [, share]) => sum + share, 0);
    // A span of only days off still has to be done: it falls on the last of them.
    if (!total) {
      days.splice(0, days.length, [end, 1]);
      total = 1;
    }
    for (const [date, share] of days) {
      const week = result.get(id)!.weeks[weekOf(date)];
      if (week) week.planned += (hours * share) / total;
    }
  }
  for (const person of result.values())
    for (const week of person.weeks) week.planned = round(week.planned);
  return result;
}
