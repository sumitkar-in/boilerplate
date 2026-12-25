import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import type { SuspensionDto } from './dto/job-change.dto';
import { hrProfile } from './entities/hr';
import { hrSuspension } from './entities/hr-job-change';

/** Periods an employee is suspended. Pay is not changed by this: that is a decision for payroll. */
@Injectable()
export class SuspensionsService {
  constructor(private readonly tenantDb: TenantDbService) {}

  list(tenant: TenantContext, employeeId: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrSuspension)
        .where(eq(hrSuspension.employeeId, employeeId))
        .orderBy(desc(hrSuspension.fromDate)),
    );
  }

  add(tenant: TenantContext, employeeId: string, dto: SuspensionDto) {
    if (dto.toDate && dto.toDate < dto.fromDate)
      throw new BadRequestException('A suspension cannot end before it starts');
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        // The profile lock keeps two requests from both passing the overlap check.
        const [profile] = await tx
          .select()
          .from(hrProfile)
          .where(eq(hrProfile.employeeId, employeeId))
          .for('update');
        assertFound(profile, 'Profile');
        const others = await tx
          .select()
          .from(hrSuspension)
          .where(eq(hrSuspension.employeeId, employeeId));
        const overlaps = others.some(
          (o) =>
            (!dto.toDate || o.fromDate <= dto.toDate) &&
            (!o.toDate || o.toDate >= dto.fromDate),
        );
        if (overlaps)
          throw new ConflictException('This overlaps another suspension');
        const [row] = await tx
          .insert(hrSuspension)
          .values({ ...dto, employeeId, createdBy: tenant.userId })
          .returning();
        return row;
      }),
    );
  }

  /** Only an open suspension can be ended; a recorded end is not rewritten. */
  async end(
    tenant: TenantContext,
    employeeId: string,
    id: string,
    toDate: string,
  ) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [cur] = await db
        .select()
        .from(hrSuspension)
        .where(
          and(eq(hrSuspension.id, id), eq(hrSuspension.employeeId, employeeId)),
        );
      assertFound(cur, 'Suspension');
      if (cur.toDate) throw new ConflictException('Already ended');
      if (toDate < cur.fromDate)
        throw new BadRequestException(
          'A suspension cannot end before it starts',
        );
      const [row] = await db
        .update(hrSuspension)
        .set({ toDate })
        .where(eq(hrSuspension.id, id))
        .returning();
      return row;
    });
  }

  /** Suspensions of several employees, for working out their status. */
  async of(tenant: TenantContext, employeeIds: string[]) {
    if (!employeeIds.length) return [];
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrSuspension)
        .where(inArray(hrSuspension.employeeId, employeeIds)),
    );
  }
}
