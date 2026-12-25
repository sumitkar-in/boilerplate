/** How far a zone is ahead of UTC at an instant, in milliseconds. */
function offsetAt(at: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(at);
  const n = (type: string) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  return (
    Date.UTC(
      n('year'),
      n('month') - 1,
      n('day'),
      n('hour'),
      n('minute'),
      n('second'),
    ) -
    Math.floor(at / 1000) * 1000
  );
}

/** The instant of `minutes` after midnight of a date on a zone's clock. An unknown zone reads as UTC. */
export function zonedInstant(
  date: string,
  minutes: number,
  timeZone?: string,
): number {
  const wall = Date.parse(`${date}T00:00:00Z`) + minutes * 60_000;
  try {
    const zone = timeZone || 'UTC';
    // Twice, so a change of offset between the guess and the answer is picked up.
    const guess = wall - offsetAt(wall, zone);
    return wall - offsetAt(guess, zone);
  } catch (e) {
    if (e instanceof RangeError) return wall;
    throw e;
  }
}
