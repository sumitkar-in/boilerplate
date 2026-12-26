import { addDays, workload, type LoadTask } from './workload';

// 2026-03-02 is a Monday.
const weeks = ['2026-03-02', '2026-03-09'];
const weekday = (_: string, date: string) =>
  [0, 6].includes(new Date(date).getUTCDay()) ? 0 : 1;
const run = (tasks: LoadTask[], today = '2026-03-02') =>
  workload({
    weeks,
    today,
    people: ['a', 'b'],
    tasks,
    hoursPerDay: 8,
    available: weekday,
  });
const task = (patch: Partial<LoadTask>): LoadTask => ({
  assigneeIds: ['a'],
  start: '2026-03-02',
  due: '2026-03-13',
  estimateMinutes: 600,
  ...patch,
});

describe('workload', () => {
  it('spreads an estimate over working days and splits it between people', () => {
    const got = run([task({ assigneeIds: ['a', 'b'] })]);
    expect(got.get('a')!.weeks).toEqual([
      { capacity: 40, planned: 2.5 },
      { capacity: 40, planned: 2.5 },
    ]);
    expect(got.get('b')!.weeks[0].planned).toBe(2.5);
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
  });

  it('puts overdue and day-off work where it can still be seen', () => {
    const late = run(
      [task({ start: '2026-02-01', due: '2026-02-10' })],
      '2026-03-04',
    );
    expect(late.get('a')!.weeks[0].planned).toBe(10);
    const weekend = run([task({ start: '2026-03-07', due: '2026-03-08' })]);
    expect(weekend.get('a')!.weeks[0].planned).toBe(10);
  });

  it('counts what it cannot place', () => {
    const got = run([
      task({ estimateMinutes: null }),
      task({ start: null, due: null }),
    ]);
    expect(got.get('a')).toMatchObject({ unestimated: 1, unscheduled: 1 });
  });
});
