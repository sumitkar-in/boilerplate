import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { AttendancePeriodsService } from '../attendance';
import { prRun } from './entities/payroll';

/** Once pay is approved on a month's attendance, it is corrected by a new payroll document, not by reopening. */
@Injectable()
export class AttendanceReopenGuard implements OnModuleInit {
  constructor(private readonly periods: AttendancePeriodsService) {}

  onModuleInit() {
    this.periods.blockReopen(async (db, tenant, month, employeeId) => {
      if (!tenant.enabledFeatures.has('payroll')) return null;
      const [run] = await db
        .select({ id: prRun.id })
        .from(prRun)
        .where(
          and(
            eq(prRun.month, month),
            inArray(prRun.status, ['approved', 'locked']),
            // The whole month is held by month runs; one person's freeze by their settlement.
            employeeId
              ? eq(prRun.employeeId, employeeId)
              : isNull(prRun.employeeId),
          ),
        )
        .limit(1);
      return run ? `Payroll for ${month} is already approved` : null;
    });
  }
}
