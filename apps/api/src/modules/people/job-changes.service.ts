import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { and, asc, desc, eq, lte } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchesService } from '../../core/org';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import type { JobChangeDto } from './dto/job-change.dto';
import { hrEmploymentHistory, hrProfile } from './entities/hr';
import { hrJobChange, type JobPlacement } from './entities/hr-job-change';
import { MastersService } from './masters.service';

const PLACEMENT_KEYS = [
  'departmentId',
  'managerId',
  'branchId',
  'designationId',
  'gradeId',
  'jobRoleId',
  'businessUnitId',
  'costCentreId',
] as const;

/** Transfers and promotions: applied at once when due, otherwise by the daily sweep. */
@Injectable()
export class JobChangesService {
  private readonly logger = new Logger(JobChangesService.name);

  constructor(
    private readonly clock: TenantClock,
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly branches: BranchesService,
    private readonly masters: MastersService,
  ) {}

  list(tenant: TenantContext, employeeId: string) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrJobChange)
        .where(eq(hrJobChange.employeeId, employeeId))
        .orderBy(desc(hrJobChange.effectiveDate)),
    );
  }

  async create(tenant: TenantContext, employeeId: string, dto: JobChangeDto) {
    const changes: JobPlacement = {};
    for (const key of PLACEMENT_KEYS) if (dto[key]) changes[key] = dto[key];
    if (!Object.keys(changes).length)
      throw new BadRequestException('Say what changes');
    await this.employees.assertPlacement(tenant, employeeId, changes);
    await this.masters.assertCostCentre(tenant, changes.costCentreId);
    const today = await this.clock.today(tenant);
    const row = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const profile = await this.lockProfile(tx, employeeId);
        if (profile.leavingDate && profile.leavingDate <= dto.effectiveDate)
          throw new ConflictException('This employee will have left by then');
        if (dto.effectiveDate < profile.joiningDate)
          throw new BadRequestException('The date is before joining');
        if (changes.branchId)
          await this.branches.assertUsable(tx, [changes.branchId]);
        await this.masters.resolve(tx, changes);
        const [created] = await tx
          .insert(hrJobChange)
          .values({
            employeeId,
            kind: dto.kind,
            effectiveDate: dto.effectiveDate,
            reason: dto.reason,
            changes,
            createdBy: tenant.userId,
          })
          .returning();
        return dto.effectiveDate <= today
          ? this.apply(tx, tenant, created)
          : created;
      }),
    );
    if (row.status === 'applied' && changes.managerId)
      await this.employees.notifyReportingChange(tenant);
    return row;
  }

  async cancel(tenant: TenantContext, employeeId: string, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(hrJobChange)
        .set({ status: 'cancelled' })
        .where(
          and(
            eq(hrJobChange.id, id),
            eq(hrJobChange.employeeId, employeeId),
            eq(hrJobChange.status, 'pending'),
          ),
        )
        .returning(),
    );
    assertFound(row, 'Pending change');
    return row;
  }

  /** Applies everything due, one transaction each, so one bad change does not hold back the rest. */
  async applyDue(tenant: TenantContext) {
    const today = await this.clock.today(tenant);
    const due = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: hrJobChange.id })
        .from(hrJobChange)
        .where(
          and(
            eq(hrJobChange.status, 'pending'),
            lte(hrJobChange.effectiveDate, today),
          ),
        )
        .orderBy(asc(hrJobChange.effectiveDate), asc(hrJobChange.createdAt)),
    );
    let applied = 0;
    let managers = false;
    const failed: string[] = [];
    for (const { id } of due) {
      try {
        const row = await this.tenantDb.withTenantDb(tenant, (db) =>
          db.transaction(async (tx) => {
            // Taken again under a lock: a second run finds it applied and does nothing.
            const [change] = await tx
              .select()
              .from(hrJobChange)
              .where(
                and(eq(hrJobChange.id, id), eq(hrJobChange.status, 'pending')),
              )
              .for('update', { skipLocked: true });
            return change ? this.apply(tx, tenant, change) : null;
          }),
        );
        if (row?.status === 'applied') {
          applied++;
          managers ||= Boolean(row.changes.managerId);
        }
      } catch (e) {
        // The id and reason only: the change itself names people and places.
        this.logger.error(
          `Job change ${id} could not be applied: ${e instanceof Error ? e.message : 'unknown error'}`,
        );
        failed.push(id);
      }
    }
    if (managers) await this.employees.notifyReportingChange(tenant);
    return { applied, failed };
  }

  private async lockProfile(tx: NodePgDatabase, employeeId: string) {
    const [profile] = await tx
      .select()
      .from(hrProfile)
      .where(eq(hrProfile.employeeId, employeeId))
      .for('update');
    assertFound(profile, 'Profile');
    return profile;
  }

  private async apply(
    tx: NodePgDatabase,
    tenant: TenantContext,
    change: typeof hrJobChange.$inferSelect,
  ) {
    const profile = await this.lockProfile(tx, change.employeeId);
    const finish = async (status: 'applied' | 'cancelled') => {
      const [row] = await tx
        .update(hrJobChange)
        .set({ status, appliedAt: status === 'applied' ? new Date() : null })
        .where(eq(hrJobChange.id, change.id))
        .returning();
      return row;
    };
    if (profile.leavingDate && profile.leavingDate <= change.effectiveDate)
      return finish('cancelled');
    const { departmentId, managerId, ...own } = change.changes;
    const moved = await this.employees.place(tx, change.employeeId, {
      departmentId,
      managerId,
    });
    if (Object.keys(own).length) {
      const master = await this.masters.resolve(tx, own);
      await tx
        .update(hrProfile)
        .set({ ...own, ...master, updatedAt: new Date() })
        .where(eq(hrProfile.id, profile.id));
    }
    const changes = { ...moved };
    for (const [key, to] of Object.entries(own)) {
      const from = profile[key as keyof typeof own];
      if (from !== to) changes[key] = { from, to };
    }
    await tx.insert(hrEmploymentHistory).values({
      employeeId: change.employeeId,
      event: change.kind,
      eventDate: change.effectiveDate,
      changes,
      createdBy: change.createdBy,
    });
    return finish('applied');
  }
}
