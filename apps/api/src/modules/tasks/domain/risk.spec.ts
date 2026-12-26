import { risks, type RiskTask } from './risk';

const task = (patch: Partial<RiskTask>): RiskTask => ({
  id: 'x',
  taskKey: 'X-1',
  title: 'x',
  dueDate: new Date('2026-03-12'),
  started: true,
  assigned: true,
  estimateMinutes: 60,
  loggedMinutes: 0,
  blockers: [],
  ...patch,
});

describe('task risk', () => {
  const today = new Date('2026-03-10');

  it('names each sign and lists the worst first', () => {
    const got = risks(
      [
        task({ title: 'fine', dueDate: new Date('2026-04-01') }),
        task({ title: 'quiet', started: false }),
        task({
          title: 'worst',
          dueDate: new Date('2026-03-01'),
          assigned: false,
          loggedMinutes: 90,
          blockers: [new Date('2026-03-20')],
        }),
      ],
      today,
    );
    expect(got.map((r) => [r.title, r.reasons])).toEqual([
      [
        'worst',
        ['overdue', 'blocked', 'blocker_late', 'over_estimate', 'unassigned'],
      ],
      ['quiet', ['not_started']],
    ]);
  });

  it('does not call a task due today overdue', () => {
    expect(risks([task({ dueDate: today })], today)).toEqual([]);
  });
});
