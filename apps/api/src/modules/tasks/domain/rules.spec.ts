import { mayRun, meets, triggeredBy } from './rules';

const task = {
  priority: 'high',
  type: 'bug',
  labels: ['ui'],
  assigneeIds: [],
};

describe('task rules', () => {
  it('matches every condition given, and everything when none is', () => {
    expect(meets(task, {})).toBe(true);
    expect(meets(task, { priority: 'high', label: 'ui' })).toBe(true);
    expect(meets(task, { priority: 'high', type: 'task' })).toBe(false);
    expect(meets({ ...task, assigneeIds: ['a'] }, { unassigned: true })).toBe(
      false,
    );
  });

  it('answers the status it names, or any', () => {
    const rule = {
      trigger: 'status_changed' as const,
      triggerStatus: 'done',
    };
    const to = (toStatus: string) => ({
      kind: 'status_changed' as const,
      toStatus,
    });
    expect(triggeredBy(rule, to('done'))).toBe(true);
    expect(triggeredBy(rule, to('todo'))).toBe(false);
    expect(triggeredBy({ ...rule, triggerStatus: null }, to('todo'))).toBe(
      true,
    );
    expect(triggeredBy(rule, { kind: 'created' })).toBe(false);
  });

  it('stops a loop and a long chain', () => {
    expect(mayRun('a', [], 3)).toBe(true);
    expect(mayRun('a', ['b', 'a'], 3)).toBe(false);
    expect(mayRun('d', ['a', 'b', 'c'], 3)).toBe(false);
  });
});
