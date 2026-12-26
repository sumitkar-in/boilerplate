import { fiscalYears } from './fiscal-years';

describe('fiscalYears', () => {
  it('runs from the first year with entries to the current one', () => {
    expect(fiscalYears('2025-03-31', '2026-04-01', 4)).toEqual([
      { start: '2026-04-01', end: '2027-03-31' },
      { start: '2025-04-01', end: '2026-03-31' },
      { start: '2024-04-01', end: '2025-03-31' },
    ]);
  });

  it('follows the calendar when the year starts in January', () => {
    expect(fiscalYears('2026-02-29', '2026-12-31', 1)).toEqual([
      { start: '2026-01-01', end: '2026-12-31' },
    ]);
  });
});
