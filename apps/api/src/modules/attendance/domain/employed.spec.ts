import { employedOnly } from './employed';

const days = (...dates: string[]) =>
  dates.map((workDate) => ({ employeeId: 'e', workDate }));
const kept = (stints: { joinedOn: string; leftOn: string | null }[]) =>
  employedOnly(
    days('2026-01-01', '2026-02-01', '2026-03-01', '2026-04-01'),
    new Map([['e', stints]]),
  ).map((d) => d.workDate);

describe('employedOnly', () => {
  it('drops days before joining', () => {
    expect(kept([{ joinedOn: '2026-03-01', leftOn: null }])).toEqual([
      '2026-03-01',
      '2026-04-01',
    ]);
  });
  it('keeps the last day and drops what follows', () => {
    expect(kept([{ joinedOn: '2025-01-01', leftOn: '2026-02-01' }])).toEqual([
      '2026-01-01',
      '2026-02-01',
    ]);
  });
  it('drops the gap of someone who came back', () => {
    expect(
      kept([
        { joinedOn: '2025-01-01', leftOn: '2026-01-31' },
        { joinedOn: '2026-04-01', leftOn: null },
      ]),
    ).toEqual(['2026-01-01', '2026-04-01']);
  });
  it('counts every day of someone with no record of stints', () => {
    expect(employedOnly(days('2026-01-01'), new Map())).toHaveLength(1);
  });
});
