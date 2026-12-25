import {
  CallHandler,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NestInterceptor,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { BranchAccessService, inScope } from '../../core/org';
import {
  getTenantContext,
  type TenantContext,
} from '../../core/tenants/tenant-context';
import { EmployeesService } from '../employees';
import { hrProfile } from './entities/hr';

/**
 * Limits People and Employees screens to the branches a user is assigned (ADR 0092). Calculations and jobs
 * do not come through here and still cover everyone. Someone with no branch is outside every limit.
 */
@Injectable()
export class PeopleScope implements OnModuleInit {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly access: BranchAccessService,
    private readonly employees: EmployeesService,
  ) {}

  onModuleInit() {
    this.employees.restrictVisibility(async (tenant) =>
      tenant.enabledFeatures.has('people') ? this.employeeIds(tenant) : null,
    );
  }

  branches(tenant: TenantContext) {
    return this.access.scope(tenant);
  }

  /** The employees in the caller's branches, or null when unrestricted. */
  async employeeIds(tenant: TenantContext): Promise<string[] | null> {
    const scope = await this.access.scope(tenant);
    if (scope === null) return null;
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ id: hrProfile.employeeId })
        .from(hrProfile)
        .where(inArray(hrProfile.branchId, [...scope])),
    );
    return rows.map((r) => r.id);
  }

  /** Answers "not found", so a limited user learns nothing about other branches. */
  async assertEmployee(tenant: TenantContext, employeeId: string) {
    const scope = await this.access.scope(tenant);
    if (scope === null) return;
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ branchId: hrProfile.branchId })
        .from(hrProfile)
        .where(eq(hrProfile.employeeId, employeeId)),
    );
    if (!row || !inScope(scope, row.branchId))
      throw new NotFoundException('Employee not found');
  }
}

type ScopedRequest = {
  method: string;
  params?: { employeeId?: string };
  body?: { branchId?: string | null; employeeId?: string };
};

/** Applied to every People controller: the employee in the path, and the branch being written, must be in scope. */
@Injectable()
export class EmployeeScopeInterceptor implements NestInterceptor {
  constructor(private readonly scope: PeopleScope) {}

  async intercept(context: ExecutionContext, next: CallHandler) {
    const req = context.switchToHttp().getRequest<ScopedRequest>();
    const tenant = getTenantContext();
    const branches = await this.scope.branches(tenant);
    if (branches !== null) {
      const { employeeId } = req.params ?? {};
      const branchId = req.body?.branchId;
      if (employeeId) await this.scope.assertEmployee(tenant, employeeId);
      if (branchId && !inScope(branches, branchId))
        throw new ForbiddenException('You are not assigned to this branch');
      // A new profile must land in one of the caller's branches, or they could not see it again.
      const creating = req.method === 'POST' && !employeeId;
      if (creating && req.body?.employeeId && !branchId)
        throw new ForbiddenException('Choose one of your branches');
    }
    return next.handle();
  }
}
