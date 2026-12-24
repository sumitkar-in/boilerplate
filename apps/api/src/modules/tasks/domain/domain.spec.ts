import { resolveAssignment } from './assignees';
import { cleanCustomFields, CustomFieldError } from './custom-field-values';
import { burndown, isDateOrderValid } from './sprint-rules';
import {
  describeChanges,
  formatTaskKey,
  positionBetween,
  reaches,
} from './task-rules';

describe('resolveAssignment', () => {
  const before = { primaryAssigneeId: 'a', assigneeIds: ['a', 'b'] };

  it('swaps the primary in the list', () => {
    expect(resolveAssignment(before, { primaryAssigneeId: 'c' })).toEqual({
      primaryAssigneeId: 'c',
      assigneeIds: ['c', 'b'],
    });
  });

  it('removes the old primary when unassigned', () => {
    expect(resolveAssignment(before, { primaryAssigneeId: null })).toEqual({
      primaryAssigneeId: null,
      assigneeIds: ['b'],
    });
  });

  it('moves the primary when it leaves the list', () => {
    expect(resolveAssignment(before, { assigneeIds: ['b'] })).toEqual({
      primaryAssigneeId: 'b',
      assigneeIds: ['b'],
    });
  });

  it('adds an explicit primary to the list', () => {
    expect(
      resolveAssignment(before, { primaryAssigneeId: 'c', assigneeIds: ['a'] }),
    ).toEqual({ primaryAssigneeId: 'c', assigneeIds: ['c', 'a'] });
  });

  it('ignores unrelated patches', () => {
    expect(resolveAssignment(before, {})).toBeNull();
  });
});

describe('cleanCustomFields', () => {
  const fields = [
    { fieldKey: 'n', label: 'N', type: 'number' as const, options: [] },
    { fieldKey: 's', label: 'S', type: 'select' as const, options: ['x'] },
    { fieldKey: 'd', label: 'D', type: 'date' as const, options: [] },
  ];

  it('drops unknown and empty values', () => {
    expect(cleanCustomFields(fields, { n: '2', s: '', zz: '1' })).toEqual({
      n: '2',
    });
  });

  it('rejects values of the wrong type', () => {
    for (const bad of [{ n: 'two' }, { s: 'y' }, { d: '12/01/2026' }])
      expect(() => cleanCustomFields(fields, bad)).toThrow(CustomFieldError);
  });

  it('keeps an unchanged legacy value', () => {
    expect(cleanCustomFields(fields, { s: 'old' }, { s: 'old' })).toEqual({
      s: 'old',
    });
  });
});

describe('sprint rules', () => {
  it('checks date order', () => {
    expect(
      isDateOrderValid(new Date('2026-01-02'), new Date('2026-01-01')),
    ).toBe(false);
    expect(isDateOrderValid(null, new Date())).toBe(true);
  });

  it('burns down by completion day', () => {
    const points = burndown(
      [
        { storyPoints: 3, completedAt: new Date('2026-01-02T10:00:00Z') },
        { storyPoints: 5, completedAt: null },
      ],
      new Date('2026-01-01'),
      new Date('2026-01-03'),
    );
    expect(points.map((p) => p.remaining)).toEqual([8, 5, 5]);
    expect(points.map((p) => p.ideal)).toEqual([8, 4, 0]);
  });
});

describe('task rules', () => {
  it('pads task keys', () => {
    expect(formatTaskKey('WS', 7)).toBe('WS-000007');
  });

  it('detects cycles', () => {
    const graph: Record<string, string[]> = { a: ['b'], b: ['c'] };
    expect(reaches('a', 'c', (id) => graph[id] ?? [])).toBe(true);
    expect(reaches('c', 'a', (id) => graph[id] ?? [])).toBe(false);
  });

  it('places a card between neighbours', () => {
    expect(positionBetween(1, 2)).toBe(1.5);
    expect(positionBetween(5, undefined)).toBe(6);
    expect(positionBetween(undefined, 5)).toBe(4);
  });

  it('describes changed fields', () => {
    expect(
      describeChanges({ status: 'todo' }, { status: 'done' }).message,
    ).toBe('Updated status todo -> done');
  });
});
