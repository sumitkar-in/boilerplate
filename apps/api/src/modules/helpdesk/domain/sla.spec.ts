import { dueAt, isOverdue, resolvedAtFor } from './sla';

const at = (h: number) => new Date(Date.UTC(2026, 0, 1, h));

describe('helpdesk response time', () => {
  it('counts clock hours from raising, and nothing without a target', () => {
    expect(dueAt(at(0), 4)).toEqual(at(4));
    expect(dueAt(at(0), undefined)).toBeNull();
  });

  it('is late while open past its time, or if settled after it', () => {
    const due = at(4);
    expect(isOverdue({ dueAt: due, resolvedAt: null }, at(3))).toBe(false);
    expect(isOverdue({ dueAt: due, resolvedAt: null }, at(5))).toBe(true);
    expect(isOverdue({ dueAt: due, resolvedAt: at(3) }, at(9))).toBe(false);
    expect(isOverdue({ dueAt: null, resolvedAt: null }, at(9))).toBe(false);
  });

  it('keeps the first settled time through closing and clears it on reopening', () => {
    expect(resolvedAtFor('open', 'resolved', at(2))).toEqual(at(2));
    expect(resolvedAtFor('resolved', 'closed', at(3))).toBeUndefined();
    expect(resolvedAtFor('resolved', 'open', at(3))).toBeNull();
    expect(resolvedAtFor('open', 'in_progress', at(3))).toBeUndefined();
  });
});
