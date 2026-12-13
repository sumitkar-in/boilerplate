/**
 * The one clock for accounting dates: today as a UTC `YYYY-MM-DD`. Used for the default date of a reversal and
 * for the "lock date cannot be in the future" rule, so the two always agree. Near midnight in a tenant ahead of
 * UTC this is still "yesterday" for them; a per-tenant time zone is a later change.
 */
export const todayUtc = (): string => new Date().toISOString().slice(0, 10);
