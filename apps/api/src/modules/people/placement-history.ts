import { Injectable, OnModuleInit } from '@nestjs/common';
import { FeatureFlagsService } from '../../core/feature-flags/feature-flags.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import { EmployeesService } from '../employees';
import { hrEmploymentHistory } from './entities/hr';

/** Keeps the employment history complete when department or manager is edited outside People. */
@Injectable()
export class PlacementHistory implements OnModuleInit {
  constructor(
    private readonly clock: TenantClock,
    private readonly employees: EmployeesService,
    private readonly flags: FeatureFlagsService,
  ) {}

  onModuleInit() {
    this.employees.onPlacementChange(async (tx, tenant, id, changes) => {
      if (!(await this.flags.isEnabled(tenant.tenantId, 'people'))) return;
      await tx.insert(hrEmploymentHistory).values({
        employeeId: id,
        event: 'change',
        eventDate: await this.clock.today(tenant),
        changes,
        createdBy: tenant.userId,
      });
    });
  }
}
