import { dateInZone } from './date-in-zone';

describe('dateInZone', () => {
  const lateEvening = new Date('2030-03-31T20:00:00Z');

  it('gives the calendar date where the tenant is', () => {
    expect(dateInZone(lateEvening, 'Asia/Kolkata')).toBe('2030-04-01');
    expect(dateInZone(lateEvening, 'America/New_York')).toBe('2030-03-31');
  });

  it('falls back to UTC for an unset or unknown zone', () => {
    expect(dateInZone(lateEvening)).toBe('2030-03-31');
    expect(dateInZone(lateEvening, 'Not/AZone')).toBe('2030-03-31');
  });
});
