import { ConflictException, Injectable } from '@nestjs/common';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { TenantContext } from '../../core/tenants/tenant-context';

/** The months in a range that are closed to change, as `YYYY-MM`. */
export type PeriodLock = (
  db: NodePgDatabase,
  from: string,
  to: string,
  employeeId: string,
) => Promise<string[]>;

/** Lets whoever freezes a month (attendance) stop leave changing inside it, without Leave knowing about them. */
@Injectable()
export class PeriodLockRegistry {
  private readonly locks = new Map<string, PeriodLock>();

  register(featureKey: string, lock: PeriodLock) {
    this.locks.set(featureKey, lock);
  }

  async assertOpen(
    db: NodePgDatabase,
    tenant: TenantContext,
    from: string,
    to: string,
    employeeId: string,
  ) {
    for (const [feature, locked] of this.locks) {
      if (!tenant.enabledFeatures?.has(feature)) continue;
      const months = await locked(db, from, to, employeeId);
      if (months.length)
        throw new ConflictException(
          `Attendance for ${[...new Set(months)].join(', ')} is locked`,
        );
    }
  }
}
