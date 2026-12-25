import { mayHold } from './hierarchy';

describe('task hierarchy', () => {
  it('goes goal, epic, story or task, subtask', () => {
    expect(mayHold('goal', 'epic')).toBe(true);
    expect(mayHold('epic', 'story')).toBe(true);
    expect(mayHold('story', 'subtask')).toBe(true);
    expect(mayHold('task', 'task')).toBe(true);
  });

  it('refuses the wrong way round', () => {
    expect(mayHold('story', 'epic')).toBe(false);
    expect(mayHold('epic', 'goal')).toBe(false);
    expect(mayHold('subtask', 'subtask')).toBe(false);
  });
});
