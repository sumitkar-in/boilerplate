import { dueDate, DUE_LINES } from './compliance-due';

describe('compliance due dates', () => {
  it('falls in the following month, with longer for March where given', () => {
    const tds = { code: 'tds' as const, day: 7, marchDue: '04-30' };
    expect(dueDate('2026-12', tds)).toBe('2027-01-07');
    expect(dueDate('2027-03', tds)).toBe('2027-04-30');
    expect(dueDate('2027-03', { code: 'pf', day: 15 })).toBe('2027-04-15');
  });

  it('matches the lines that owe each deposit', () => {
    expect(DUE_LINES.pf.test('eps_employer')).toBe(true);
    expect(DUE_LINES.esi.test('pf_employee')).toBe(false);
  });
});
