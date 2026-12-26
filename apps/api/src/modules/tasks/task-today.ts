import type { TenantClock } from '../../core/tenants/tenant-clock';

/**
 * Task dates are stored as UTC midnight of a calendar date, so "today" is the tenant's calendar
 * date written the same way. Something due today is not yet overdue.
 */
export async function taskToday(
  clock: TenantClock,
  tenant: { tenantId: string },
  at = new Date(),
): Promise<Date> {
  return new Date(`${await clock.today(tenant, at)}T00:00:00Z`);
}
