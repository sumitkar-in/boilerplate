import { computeDay, workDateOf, type ShiftWindow } from './day';
import { zonedInstant } from './zoned';

const at = (date: string, clock: string) => Date.parse(`${date}T${clock}:00Z`);
const shift = (date: string, start: string, hours = 9): ShiftWindow => ({
  date,
  start: at(date, start),
  end: at(date, start) + hours * 3_600_000,
  breakMinutes: 60,
  graceInMinutes: 10,
  graceOutMinutes: 10,
  fullDayMinutes: 480,
  halfDayMinutes: 240,
  overtimeAfterMinutes: 30,
  isFlexible: false,
});
const day = shift('2030-01-08', '09:00');
const run = (clocks: string[], over = true, extra = {}) =>
  computeDay({
    shift: day,
    punches: clocks.map((c) => at('2030-01-08', c)),
    offDay: null,
    leaveUnits: 0,
    tracked: true,
    over,
    ...extra,
  });

describe('attendance day', () => {
  it('reads a clock in a time zone as an instant', () => {
    expect(zonedInstant('2030-01-08', 540, 'Asia/Kolkata')).toBe(
      at('2030-01-08', '03:30'),
    );
    expect(zonedInstant('2030-01-08', 540, 'Not/AZone')).toBe(
      at('2030-01-08', '09:00'),
    );
  });

  it('keeps a night shift on the date it started', () => {
    const nights = [
      shift('2030-01-07', '22:00', 8),
      shift('2030-01-08', '22:00', 8),
    ];
    const on = (date: string, clock: string) =>
      workDateOf(at(date, clock), nights, 240, 360);
    expect(on('2030-01-08', '06:15')).toBe('2030-01-07');
    expect(on('2030-01-08', '21:50')).toBe('2030-01-08');
    expect(on('2030-01-08', '15:00')).toBeNull();
  });

  it('takes the break off one pair and uses real gaps otherwise', () => {
    expect(run(['09:00', '18:00'])).toMatchObject({
      status: 'present',
      workedMinutes: 480,
      breakMinutes: 60,
    });
    expect(run(['09:00', '13:00', '13:30', '18:00'])).toMatchObject({
      workedMinutes: 480,
      breakMinutes: 60,
    });
  });

  it('counts late, early and overtime beyond the grace', () => {
    expect(run(['09:10', '18:00'])).toMatchObject({ lateMinutes: 0 });
    expect(run(['09:30', '17:00'])).toMatchObject({
      lateMinutes: 30,
      earlyMinutes: 60,
      status: 'half_day',
      absentUnits: 500,
    });
    expect(run(['09:00', '19:00'])).toMatchObject({ overtimeMinutes: 60 });
  });

  it('handles absence, a missing punch and a day still open', () => {
    expect(run([])).toMatchObject({ status: 'absent', absentUnits: 1000 });
    expect(run(['09:00'])).toMatchObject({
      status: 'missing_punch',
      absentUnits: 0,
    });
    expect(run(['09:00'], false).status).toBe('pending');
    expect(run([], true, { tracked: false }).status).toBe('not_tracked');
    expect(run([], true, { offDay: 'holiday' }).status).toBe('holiday');
    expect(run([], true, { leaveUnits: 1000 }).status).toBe('leave');
    expect(run([], true, { onDuty: true })).toMatchObject({
      status: 'present',
      absentUnits: 0,
    });
    expect(run(['09:00', '13:00'], true, { leaveUnits: 500 })).toMatchObject({
      status: 'present',
      absentUnits: 0,
    });
  });
});
