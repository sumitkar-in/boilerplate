import {
  holderOf,
  parseDeviceLog,
  readId,
  readInstant,
  withoutRepeats,
} from './device-log';

describe('device log', () => {
  it('reads tab-separated terminal lines and CSV, skipping a heading and reporting bad lines', () => {
    const attlog =
      '    7\t2026-03-02 09:00:05\t0\t1\t0\r\n7\t2026-03-02 18:01:00\t1\t15\t0\n\n';
    expect(parseDeviceLog(attlog)).toEqual({
      reads: [
        { deviceUser: '7', local: '2026-03-02 09:00:05' },
        { deviceUser: '7', local: '2026-03-02 18:01:00' },
      ],
      badLines: [],
    });
    const csv =
      'user,time\n"A1","2026-03-02T09:00"\nA1,2026-02-31 09:00\n,2026-03-02 09:00';
    expect(parseDeviceLog('7\t02/03/2026 09:00')).toEqual({
      reads: [],
      badLines: [1],
    });
    expect(parseDeviceLog(csv, { heading: true })).toEqual({
      reads: [{ deviceUser: 'A1', local: '2026-03-02 09:00:00' }],
      badLines: [3, 4],
    });
  });

  it('turns the device clock into an instant and gives one id per read', () => {
    expect(
      readInstant('2026-03-02 09:00:05', 'Asia/Kolkata').toISOString(),
    ).toBe('2026-03-02T03:30:05.000Z');
    expect(
      readId('SN1', { deviceUser: '7', local: '2026-03-02 09:00:05' }),
    ).toBe('SN1:7@2026-03-02 09:00:05');
  });

  it('follows a number that changes hands, preferring the device own enrolment', () => {
    const list = [
      {
        deviceId: null,
        deviceUser: '7',
        employeeId: 'a',
        fromDate: '2026-01-01',
      },
      {
        deviceId: null,
        deviceUser: '7',
        employeeId: null,
        fromDate: '2026-02-01',
      },
      {
        deviceId: null,
        deviceUser: '7',
        employeeId: 'b',
        fromDate: '2026-03-01',
      },
      {
        deviceId: 'd2',
        deviceUser: '7',
        employeeId: 'c',
        fromDate: '2026-01-01',
      },
    ];
    expect(holderOf(list, 'd1', '7', '2026-01-15')).toBe('a');
    expect(holderOf(list, 'd1', '7', '2026-02-15')).toBeNull();
    expect(holderOf(list, 'd1', '7', '2026-03-01')).toBe('b');
    expect(holderOf(list, 'd2', '7', '2026-03-01')).toBe('c');
    expect(holderOf(list, 'd1', '8', '2026-03-01')).toBeNull();
  });

  it('ignores a device reading twice, but not a deliberate punch', () => {
    const punches = [
      { at: 0, fromDevice: true },
      { at: 5_000, fromDevice: true },
      { at: 30_000, fromDevice: false },
      { at: 100_000, fromDevice: true },
    ];
    expect(withoutRepeats(punches, 60)).toEqual([0, 30_000, 100_000]);
    expect(withoutRepeats(punches, 0)).toEqual([0, 5_000, 30_000, 100_000]);
  });
});
