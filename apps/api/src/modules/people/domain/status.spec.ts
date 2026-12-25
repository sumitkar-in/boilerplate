import { employmentStatus } from './status';

const base = {
  leavingDate: null,
  probationEndDate: null,
  confirmationDate: null,
};
const today = '2026-06-15';

describe('employmentStatus', () => {
  it('follows left, suspended, notice, probation, confirmed', () => {
    const open = [{ fromDate: '2026-06-01', toDate: null }];
    expect(employmentStatus(base, [], today)).toBe('confirmed');
    const trial = { ...base, probationEndDate: '2026-01-01' };
    expect(employmentStatus(trial, [], today)).toBe('probation');
    const notice = { ...trial, leavingDate: '2026-07-01' };
    expect(employmentStatus(notice, [], today)).toBe('notice');
    expect(employmentStatus(notice, open, today)).toBe('suspended');
    const gone = { ...base, leavingDate: today };
    expect(employmentStatus(gone, open, today)).toBe('left');
  });

  it('ignores a suspension that has not started or has ended', () => {
    const periods = [
      { fromDate: '2026-07-01', toDate: null },
      { fromDate: '2026-05-01', toDate: '2026-06-14' },
    ];
    expect(employmentStatus(base, periods, today)).toBe('confirmed');
  });
});
