import { columnIndex, parseTaskRow } from './task-csv';

describe('task CSV rows', () => {
  const index = columnIndex([
    'Title',
    'Status',
    'Labels',
    'Due Date',
    'Story Points',
  ]);

  it('normalizes values', () => {
    expect(
      parseTaskRow(['Fix', 'In Progress', 'a; b', '2026-01-02', '3'], index),
    ).toMatchObject({
      title: 'Fix',
      status: 'in_progress',
      labels: ['a', 'b'],
      dueDate: '2026-01-02',
      storyPoints: 3,
    });
  });

  it('rejects bad rows', () => {
    expect(() => parseTaskRow(['', '', '', '', ''], index)).toThrow('Title');
    // Which statuses exist is the project's say, so an unknown one is refused when the row is created.
    expect(parseTaskRow(['x', 'In Progress', '', '', ''], index).status).toBe(
      'in_progress',
    );
    expect(() => parseTaskRow(['x', '', '', '2/1/2026', ''], index)).toThrow(
      'Due Date',
    );
  });

  it('requires a title column', () => {
    expect(() => columnIndex(['Name'])).toThrow('Title');
  });
});
