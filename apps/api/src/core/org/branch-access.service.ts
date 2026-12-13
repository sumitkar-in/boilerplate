import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ORG_BRANCH_ACCESS_BYPASS } from '@boilerplate/contracts';
import { asc, eq, inArray } from 'drizzle-orm';
import { AuditLogService } from '../common/audit-log.service';
import { TenantDbService } from '../database/tenant-db.service';
import { branches, orgUserBranches } from '../database/schema/tenant-schema';
import { hasPermission } from '../rbac/permissions';
import type { TenantContext } from '../tenants/tenant-context';
import { inScope, resolveScope, type BranchScope } from './branch-access';

/** Which branches a user may see and post to (ADR 0092). Modules call `scope()` and apply it to their own reads. */
@Injectable()
export class BranchAccessService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly audit: AuditLogService,
  ) {}

  /** The current user's scope: null when unrestricted, otherwise the branch ids they are limited to. */
  async scope(tenant: TenantContext): Promise<BranchScope> {
    if (hasPermission(tenant.permissions, ORG_BRANCH_ACCESS_BYPASS))
      return null;
    const rows = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({ branchId: orgUserBranches.branchId })
        .from(orgUserBranches)
        .where(eq(orgUserBranches.userId, tenant.userId)),
    );
    return resolveScope(
      false,
      rows.map((r) => r.branchId),
    );
  }

  /** A restricted user must name a branch, and it must be one of theirs. */
  async assertCanPost(
    tenant: TenantContext,
    branchId: string | null | undefined,
  ): Promise<void> {
    const scope = await this.scope(tenant);
    if (scope === null) return;
    if (!branchId)
      throw new ForbiddenException(
        'Your account can post only to its assigned branches: choose one',
      );
    if (!inScope(scope, branchId))
      throw new ForbiddenException('You are not assigned to this branch');
  }

  async mine(tenant: TenantContext) {
    const scope = await this.scope(tenant);
    return { restricted: scope !== null, branchIds: scope ? [...scope] : [] };
  }

  async list(tenant: TenantContext, userId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => ({
      userId,
      branches: await db
        .select({
          id: branches.id,
          code: branches.code,
          name: branches.name,
        })
        .from(orgUserBranches)
        .innerJoin(branches, eq(branches.id, orgUserBranches.branchId))
        .where(eq(orgUserBranches.userId, userId))
        .orderBy(asc(branches.code)),
    }));
  }

  /** Replaces the user's whole list. An empty list removes the limit. */
  async replace(tenant: TenantContext, userId: string, branchIds: string[]) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        if (branchIds.length) {
          const known = await tx
            .select({ id: branches.id })
            .from(branches)
            .where(inArray(branches.id, branchIds));
          if (known.length !== branchIds.length)
            throw new BadRequestException('Unknown branch');
        }
        await tx
          .delete(orgUserBranches)
          .where(eq(orgUserBranches.userId, userId));
        if (branchIds.length)
          await tx
            .insert(orgUserBranches)
            .values(branchIds.map((branchId) => ({ userId, branchId })));
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'org.user-branches.replaced',
      metadata: { subjectUserId: userId, count: branchIds.length },
    });
    return this.list(tenant, userId);
  }
}
