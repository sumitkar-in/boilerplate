import { Injectable } from '@nestjs/common';
import { dateInZone } from './date-in-zone';
import type { TenantContext } from './tenant-context';
import { TenantsService } from './tenants.service';

/** "Today" for a tenant: the calendar date in its own time zone, not the server's. */
@Injectable()
export class TenantClock {
  constructor(private readonly tenants: TenantsService) {}

  async today(tenant: Pick<TenantContext, 'tenantId'>, at = new Date()) {
    const settings = await this.tenants.getSettings(tenant.tenantId);
    return dateInZone(at, settings?.settings.general.timezone);
  }
}
