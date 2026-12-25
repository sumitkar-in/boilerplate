import { canMove, keepsBothEnds, missingFor, statusKey } from './status-rules';

const bare = {
  assigneeIds: [],
  dueDate: null,
  description: '  ',
  storyPoints: null,
  estimateMinutes: null,
};

describe('task status rules', () => {
  it('allows any move unless the status lists its next ones', () => {
    expect(canMove({ key: 'a', category: 'todo' }, 'z')).toBe(true);
    const only = { key: 'a', category: 'todo' as const, allowedTo: ['b'] };
    expect(canMove(only, 'b')).toBe(true);
    expect(canMove(only, 'c')).toBe(false);
    expect(canMove(only, 'a')).toBe(true);
  });

  it('names what a task lacks', () => {
    expect(missingFor(['assignee', 'description'], bare, 0)).toEqual([
      'assignee',
      'description',
    ]);
    expect(missingFor(['blockersDone'], bare, 1)).toEqual(['blockersDone']);
    expect(missingFor(['storyPoints'], { ...bare, storyPoints: 0 }, 0)).toEqual(
      [],
    );
  });

  it('keeps a start and an end', () => {
    expect(keepsBothEnds([{ category: 'todo' }, { category: 'done' }])).toBe(
      true,
    );
    expect(keepsBothEnds([{ category: 'todo' }])).toBe(false);
  });

  it('makes an unused key from a name', () => {
    expect(statusKey('Ready for QA!', new Set())).toBe('ready_for_qa');
    expect(statusKey('Done', new Set(['done', 'done_2']))).toBe('done_3');
    expect(statusKey('***', new Set())).toBe('status');
  });
});
