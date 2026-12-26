import { isDue, wallClock } from './digest-due';

const when = { digestHour: 8, digestWeekday: 1 };

describe('digest timing', () => {
  it("reads the company's own clock", () => {
    // Sunday evening in London is already Monday morning in Kolkata.
    const at = new Date('2026-03-01T20:00:00Z');
    expect(wallClock(at, 'Asia/Kolkata')).toEqual({
      date: '2026-03-02',
      hour: 1,
      weekday: 1,
    });
    expect(wallClock(at, 'UTC').weekday).toBe(7);
    expect(wallClock(at, 'not/a-zone').date).toBe('2026-03-01');
  });

  it('waits for the hour, and for the day when weekly', () => {
    expect(isDue('daily', { hour: 7, weekday: 1 }, when)).toBe(false);
    expect(isDue('daily', { hour: 9, weekday: 3 }, when)).toBe(true);
    expect(isDue('weekly', { hour: 9, weekday: 3 }, when)).toBe(false);
    expect(isDue('weekly', { hour: 8, weekday: 1 }, when)).toBe(true);
  });
});
