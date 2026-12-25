import { dueAction } from './due';
import type { Step } from './chain';

const step: Step = {
  approver: { type: 'reporting_line' },
  remindAfterHours: 24,
  escalateAfterHours: 48,
  escalateTo: { type: 'role', roleKey: 'admin' },
};
const start = new Date('2030-01-01T00:00:00Z');
const after = (hours: number) => new Date(start.getTime() + hours * 3_600_000);

describe('due approval action', () => {
  it('reminds, then escalates, each once', () => {
    expect(dueAction(step, start, after(23), new Set())).toBeUndefined();
    expect(dueAction(step, start, after(24), new Set())).toBe('remind');
    expect(
      dueAction(step, start, after(30), new Set(['remind'])),
    ).toBeUndefined();
    expect(dueAction(step, start, after(48), new Set(['remind']))).toBe(
      'escalate',
    );
    expect(
      dueAction(step, start, after(90), new Set(['escalate'])),
    ).toBeUndefined();
  });
});
