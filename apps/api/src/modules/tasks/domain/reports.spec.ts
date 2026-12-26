import { durations, flow, type FlowTask } from './reports';

const at = (day: string) => new Date(`2026-03-${day}T12:00:00Z`);
const task: FlowTask = {
  createdAt: at('01'),
  completedAt: at('05'),
  history: [
    { at: at('01'), category: 'todo' },
    { at: at('03'), category: 'in_progress' },
    { at: at('05'), category: 'done' },
  ],
};

describe('task reports', () => {
  it('follows a task through the days', () => {
    const points = flow([task], 6, at('06'));
    expect(points.map((p) => [p.todo, p.inProgress, p.done])).toEqual([
      [1, 0, 0],
      [1, 0, 0],
      [0, 1, 0],
      [0, 1, 0],
      [0, 0, 1],
      [0, 0, 1],
    ]);
  });

  it('copes with a task that has no history', () => {
    const old = { ...task, history: [] };
    expect(flow([old], 1, at('06'))[0].done).toBe(1);
    expect(durations([old], at('01')).cycle.count).toBe(0);
  });

  it('measures lead from creation and cycle from starting', () => {
    const { lead, cycle } = durations([task], at('01'));
    expect(lead).toEqual({ count: 1, averageDays: 4, medianDays: 4 });
    expect(cycle.averageDays).toBe(2);
    expect(durations([task], at('06')).lead.count).toBe(0);
  });
});
