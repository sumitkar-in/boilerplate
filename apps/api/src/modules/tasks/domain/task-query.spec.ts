import { parseTaskQuery, TaskQueryError } from './task-query';

describe('task query language', () => {
  it('reads fields, negation, quotes, dates and words', () => {
    expect(
      parseTaskQuery(
        'status:todo,done -label:"big ui" due<2026-02-01 is:open login',
      ),
    ).toEqual([
      { field: 'status', values: ['todo', 'done'], not: false },
      { field: 'label', values: ['big ui'], not: true },
      { field: 'due', op: '<', value: '2026-02-01', not: false },
      { field: 'is', value: 'open', not: false },
      { field: 'text', value: 'login', not: false },
    ]);
    expect(parseTaskQuery('"two words"')[0]).toMatchObject({
      value: 'two words',
    });
    expect(parseTaskQuery('  ')).toEqual([]);
  });

  it('says what is wrong instead of guessing', () => {
    for (const bad of [
      'priority:huge',
      'label:,',
      'assignee:,',
      'owner:me',
      'assignee:bob',
      'due:2026-01-01',
      'due<soon',
      'status<done',
      'is:blocked',
      Array(30).fill('a').join(' '),
    ])
      expect(() => parseTaskQuery(bad)).toThrow(TaskQueryError);
  });
});
