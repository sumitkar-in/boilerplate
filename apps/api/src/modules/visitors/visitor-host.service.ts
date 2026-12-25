import { ConflictException, Injectable, Logger } from '@nestjs/common';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { NotificationsService } from '../notifications';

type Visit = {
  name: string;
  company: string | null;
  purpose: string | null;
  hostEmployeeId: string | null;
};

@Injectable()
export class VisitorHostService {
  private readonly logger = new Logger(VisitorHostService.name);

  constructor(
    private readonly employees: EmployeesService,
    private readonly notifications: NotificationsService,
  ) {}

  /** The host columns to store: an employee's current name, or the free text given. */
  async resolve(
    tenant: TenantContext,
    hostEmployeeId: string | null | undefined,
    hostName: string | null | undefined,
  ) {
    if (!hostEmployeeId) {
      return { hostEmployeeId: null, hostName: hostName ?? null };
    }
    if (!tenant.enabledFeatures.has('employees')) {
      throw new ConflictException('Turn on Employees to pick a host');
    }
    const host = await this.employees.findOne(tenant, hostEmployeeId);
    return { hostEmployeeId: host.id, hostName: host.name };
  }

  /** Tells the host their visitor has arrived. A mail failure never undoes a check-in. */
  async notifyArrival(tenant: TenantContext, visit: Visit) {
    if (
      !visit.hostEmployeeId ||
      !tenant.enabledFeatures.has('employees') ||
      !tenant.enabledFeatures.has('notifications')
    ) {
      return;
    }
    try {
      const host = await this.employees.findOne(tenant, visit.hostEmployeeId);
      const from = visit.company ? ` from ${visit.company}` : '';
      const why = visit.purpose ? `\nPurpose: ${visit.purpose}` : '';
      await this.notifications.sendEmail(
        tenant,
        host.email,
        'Your visitor has arrived',
        `${visit.name}${from} has checked in to see you.${why}`,
      );
    } catch (err) {
      this.logger.warn(
        `Could not notify a host: ${err instanceof Error ? err.name : 'error'}`,
      );
    }
  }
}
