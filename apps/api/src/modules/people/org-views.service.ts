import { Injectable } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { LegalEntitiesService, MAIN_ENTITY } from '../../core/org';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { countBy, monthlyHeadcount, orgRows } from './domain/org-views';
import { hrProfile, hrStint } from './entities/hr';

/** The organisation chart and headcount, both limited to `only` when the caller is limited to some branches. */
@Injectable()
export class OrgViewsService {
  constructor(
    private readonly clock: TenantClock,
    private readonly tenantDb: TenantDbService,
    private readonly employees: EmployeesService,
    private readonly entities: LegalEntitiesService,
  ) {}

  /** Employed people by reporting line. Someone without an HR profile is counted as employed. */
  async chart(tenant: TenantContext, only: string[] | null) {
    const { people, profiles, today } = await this.load(tenant, only);
    const profile = new Map(profiles.map((p) => [p.employeeId, p]));
    const current = people.filter((p) => {
      const left = profile.get(p.id)?.leavingDate;
      return !left || left > today;
    });
    return orgRows(current).map((r) => ({
      id: r.id,
      name: r.name,
      managerId: r.managerId,
      depth: r.depth,
      designation: profile.get(r.id)?.designation ?? null,
    }));
  }

  /** Today's counts by each dimension, and the total at each month end. */
  async headcount(
    tenant: TenantContext,
    months: number,
    only: string[] | null,
  ) {
    const { people, profiles, today } = await this.load(tenant, only);
    const current = profiles.filter(
      (p) => !p.leavingDate || p.leavingDate > today,
    );
    const department = new Map(people.map((p) => [p.id, p.departmentId]));
    const companyOf = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.entities.byBranch(db),
    );
    const stints = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrStint)
        .where(only ? inArray(hrStint.employeeId, only) : undefined),
    );
    return {
      total: current.length,
      branchId: countBy(current, (p) => p.branchId),
      companyId: countBy(
        current,
        (p) => (p.branchId && companyOf.get(p.branchId)) || MAIN_ENTITY,
      ),
      departmentId: countBy(current, (p) => department.get(p.employeeId)),
      designationId: countBy(current, (p) => p.designationId),
      gradeId: countBy(current, (p) => p.gradeId),
      jobRoleId: countBy(current, (p) => p.jobRoleId),
      businessUnitId: countBy(current, (p) => p.businessUnitId),
      costCentreId: countBy(current, (p) => p.costCentreId),
      type: countBy(current, (p) => p.type),
      workTime: countBy(current, (p) => p.workTime),
      monthly: monthlyHeadcount(stints, today, months),
    };
  }

  private async load(tenant: TenantContext, only: string[] | null) {
    const today = await this.clock.today(tenant);
    const all = await this.employees.reportingLines(tenant);
    const allowed = only && new Set(only);
    const people = allowed ? all.filter((p) => allowed.has(p.id)) : all;
    const profiles = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select()
        .from(hrProfile)
        .where(only ? inArray(hrProfile.employeeId, only) : undefined),
    );
    return { people, profiles, today };
  }
}
