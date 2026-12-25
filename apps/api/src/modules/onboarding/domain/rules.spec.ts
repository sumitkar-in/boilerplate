import { dueDate, isFinished, renderLetter, unknownFields } from './rules';

describe('onboarding rules', () => {
  it('counts due dates from the joining date, before or after it', () => {
    expect(dueDate('2026-03-01', -1)).toBe('2026-02-28');
    expect(dueDate('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('finishes when no required task is pending', () => {
    expect(
      isFinished([
        { isRequired: true, status: 'done' },
        { isRequired: true, status: 'skipped' },
        { isRequired: false, status: 'pending' },
      ]),
    ).toBe(true);
    expect(isFinished([{ isRequired: true, status: 'pending' }])).toBe(false);
  });

  it('keeps an all-optional journey open while anything is pending', () => {
    const optional = { isRequired: false };
    expect(isFinished([{ ...optional, status: 'pending' }])).toBe(false);
    expect(isFinished([{ ...optional, status: 'done' }])).toBe(true);
  });

  it('fills known fields and names the unknown ones', () => {
    const values = {
      'employee.name': 'Asha',
      'employee.email': 'a@x.test',
      joiningDate: '2026-04-01',
      today: '2026-03-01',
      company: 'Acme',
    };
    expect(
      renderLetter('Dear {{ employee.name }} of {{company}}', values),
    ).toBe('Dear Asha of Acme');
    expect(unknownFields('{{salary}} {{today}}')).toEqual(['salary']);
    // A long unclosed field must not stall the server.
    expect(unknownFields(`{{${' '.repeat(100_000)}`)).toEqual([]);
  });
});
