import { assertSegments, resolveAssignment, type Assignment } from './shift';

const assign = (
  shiftId: string,
  targetType: Assignment['targetType'],
  targetId: string | null,
  fromDate = '2030-01-01',
  toDate: string | null = null,
): Assignment => ({ shiftId, targetType, targetId, fromDate, toDate });

describe('shifts', () => {
  it('accepts night and split shifts, and refuses overlaps', () => {
    expect(() => assertSegments([{ start: 1320, end: 1800 }])).not.toThrow();
    expect(() =>
      assertSegments([
        { start: 360, end: 600 },
        { start: 960, end: 1200 },
      ]),
    ).not.toThrow();
    expect(() =>
      assertSegments([
        { start: 360, end: 700 },
        { start: 600, end: 900 },
      ]),
    ).toThrow();
    expect(() => assertSegments([{ start: 0, end: 1500 }])).toThrow();
    expect(() => assertSegments([])).toThrow();
  });

  it('takes the most specific assignment in force', () => {
    const all = [
      assign('general', 'default', null),
      assign('branch', 'branch', 'b1'),
      assign('dept', 'department', 'd1'),
      assign('mine', 'employee', 'e1', '2030-03-01', '2030-03-31'),
    ];
    const me = { employeeId: 'e1', departmentId: 'd1', branchId: 'b1' };
    const on = (date: string, who = me) =>
      resolveAssignment(all, who, date)?.shiftId ?? null;
    expect(on('2030-03-15')).toBe('mine');
    expect(on('2030-04-01')).toBe('dept');
    expect(on('2030-04-01', { ...me, departmentId: null as never })).toBe(
      'branch',
    );
    expect(on('2029-12-31')).toBeNull();
  });
});
