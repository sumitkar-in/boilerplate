import { zonedInstant } from './zoned';

export type DeviceRead = {
  deviceUser: string;
  /** The device's clock: `YYYY-MM-DD HH:mm:ss`. */
  local: string;
};

const LOCAL_TIME = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?$/;
const MAX_USER = 40;

function localTime(value: string): string | null {
  const m = LOCAL_TIME.exec(value);
  if (!m) return null;
  const [, date, hour, minute, second = '00'] = m;
  const whole = `${date} ${hour}:${minute}:${second}`;
  const at = Date.parse(`${date}T${hour}:${minute}:${second}Z`);
  // Refuses what Date would roll over, such as 31 February.
  return Number.isNaN(at) ||
    new Date(at).toISOString().slice(0, 19) !== whole.replace(' ', 'T')
    ? null
    : whole;
}

/**
 * Reads a terminal's log: the tab-separated lines ZKTeco and eSSL terminals push and export (number, time, then
 * fields we do not need), or a CSV of number and time. In an uploaded file a first line
 * without a time is a heading; a terminal's push has none, so there it is reported like any other bad line.
 */
export function parseDeviceLog(text: string, { heading = false } = {}) {
  const reads: DeviceRead[] = [];
  const badLines: number[] = [];
  text.split(/\r?\n/).forEach((line, index) => {
    if (!line.trim()) return;
    const [user, time] = line
      .split(line.includes('\t') ? '\t' : ',')
      .map((f) => f.trim().replace(/^"|"$/g, ''));
    const local = localTime(time ?? '');
    if (user && user.length <= MAX_USER && local)
      reads.push({ deviceUser: user, local });
    else if (!heading || index > 0 || local) badLines.push(index + 1);
  });
  return { reads, badLines };
}

/** The instant a read happened, given the zone of the device's clock. */
export function readInstant(local: string, timeZone: string): Date {
  const [date, time] = local.split(' ');
  const [hour, minute, second] = time.split(':').map(Number);
  return new Date(
    zonedInstant(date, hour * 60 + minute, timeZone) + second * 1000,
  );
}

/** The same read gets the same id however it arrives, so a file and a push cannot both count it. */
export const readId = (serial: string, read: DeviceRead) =>
  `${serial}:${read.deviceUser}@${read.local}`;

export type Enrolment = {
  deviceId: string | null;
  deviceUser: string;
  employeeId: string | null;
  fromDate: string;
};

/** The enrolment in force for a number on a date: this device's own before a general one, then the latest. */
export function enrolmentFor<T extends Enrolment>(
  enrolments: T[],
  deviceId: string,
  deviceUser: string,
  date: string,
): T | undefined {
  return enrolments
    .filter(
      (e) =>
        e.deviceUser === deviceUser &&
        e.fromDate <= date &&
        (e.deviceId === null || e.deviceId === deviceId),
    )
    .sort(
      (a, b) =>
        Number(b.deviceId !== null) - Number(a.deviceId !== null) ||
        b.fromDate.localeCompare(a.fromDate),
    )[0];
}

/** Who a number meant on a date; nobody when unenrolled or released. */
export const holderOf = (
  enrolments: Enrolment[],
  deviceId: string,
  deviceUser: string,
  date: string,
) => enrolmentFor(enrolments, deviceId, deviceUser, date)?.employeeId ?? null;

/** Drops a device's repeat reads: one within `seconds` of the last punch that counted. */
export function withoutRepeats(
  punches: { at: number; fromDevice: boolean }[],
  seconds: number,
): number[] {
  const kept: number[] = [];
  for (const p of punches) {
    const last = kept[kept.length - 1];
    if (p.fromDevice && last !== undefined && p.at - last < seconds * 1000)
      continue;
    kept.push(p.at);
  }
  return kept;
}

/** The instants of punches that count, in order: a device's repeat reads are dropped. */
export const countedPunches = (
  punches: { punchedAt: Date; source: string }[],
  seconds: number,
) =>
  withoutRepeats(
    punches
      .map((p) => ({
        at: p.punchedAt.getTime(),
        fromDevice: p.source === 'device',
      }))
      .sort((a, b) => a.at - b.at),
    seconds,
  );
