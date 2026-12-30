/**
 * Today as a UTC `YYYY-MM-DD`, for the few places with no tenant at hand. Anything that knows its tenant uses
 * `TenantClock`, so "today" is the day in the tenant's own time zone.
 */
export const todayUtc = (): string => new Date().toISOString().slice(0, 10);
