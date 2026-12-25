/** YYYY-MM-DD of an instant in an IANA time zone; an unset or unknown zone reads as UTC. */
export function dateInZone(at: Date, timeZone?: string): string {
  const format = (zone: string) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(at);
  try {
    return format(timeZone || 'UTC');
  } catch (err) {
    if (err instanceof RangeError) return format('UTC');
    throw err;
  }
}
