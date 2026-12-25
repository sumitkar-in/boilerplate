import { unpaidUnits } from './unpaid';

// September 2030: 30 days, starting on a Sunday.
const month = { first: '2030-09-01', last: '2030-09-30' };
const calendar = { weeklyOff: [0, 6], holidays: new Set<string>() };
const employed = [{ joinedOn: '2029-01-01', leftOn: null }];
const request = (fromDate: string, toDate: string, units: number) => ({
  fromDate,
  toDate,
  units,
  countNonWorking: false,
});

describe('unpaid leave in a month', () => {
  it('counts only working days for an ordinary request', () => {
    const asked = [request('2030-09-06', '2030-09-09', 2000)];
    expect(unpaidUnits(asked, employed, month, calendar)).toBe(2000);
  });

  it('leaves nothing payable when every working day is unpaid', () => {
    const asked = [request('2030-08-20', '2030-10-10', 36000)];
    expect(unpaidUnits(asked, employed, month, calendar)).toBe(30000);
  });

  it('stops at the leaving date', () => {
    const stints = [{ joinedOn: '2029-01-01', leftOn: '2030-09-13' }];
    const part = [request('2030-09-12', '2030-09-20', 7000)];
    expect(unpaidUnits(part, stints, month, calendar)).toBe(2000);
    const all = [request('2030-09-02', '2030-09-30', 21000)];
    expect(unpaidUnits(all, stints, month, calendar)).toBe(30000);
  });

  it('keeps half days, and does not treat them as a day fully missed', () => {
    const half = [request('2030-09-02', '2030-09-02', 500)];
    expect(unpaidUnits(half, employed, month, calendar)).toBe(500);
  });
});
