import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { createHash, randomBytes } from 'node:crypto';
import { AuditLogService } from '../common/audit-log.service';
import { CORE_DB, type CoreDb } from '../database/database.providers';
import { scimTokens } from '../database/schema/core-schema';
import { TenantDbService } from '../database/tenant-db.service';
import { userGroup } from '../groups/group.schema';
import type { TenantContext } from '../tenants/tenant-context';
import { TenantsService } from '../tenants/tenants.service';

export const SCIM_TOKEN_PREFIX = 'scim_';

/** The company a directory call is for, taken from its token and nothing else. */
export type ScimCaller = TenantContext & { actorId: string };

const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');

@Injectable()
export class ScimTokenService {
  constructor(
    @Inject(CORE_DB) private readonly db: CoreDb,
    private readonly tenants: TenantsService,
    private readonly tenantDb: TenantDbService,
    private readonly audit: AuditLogService,
  ) {}

  async status(tenant: TenantContext) {
    const [row] = await this.db
      .select({
        prefix: scimTokens.prefix,
        createdAt: scimTokens.createdAt,
        lastUsedAt: scimTokens.lastUsedAt,
      })
      .from(scimTokens)
      .where(eq(scimTokens.tenantId, tenant.tenantId));
    return { token: row ?? null };
  }

  /** Makes a token, replacing any before it. The only time it is returned. */
  async issue(tenant: TenantContext) {
    const token = SCIM_TOKEN_PREFIX + randomBytes(32).toString('base64url');
    const values = {
      tokenHash: hash(token),
      prefix: token.slice(0, 12),
      createdBy: tenant.userId,
      createdAt: new Date(),
      lastUsedAt: null,
    };
    await this.db
      .insert(scimTokens)
      .values({ tenantId: tenant.tenantId, ...values })
      .onConflictDoUpdate({ target: scimTokens.tenantId, set: values });
    await this.record(tenant, 'scim.token_issued');
    return { token };
  }

  /** Ends provisioning; the groups it kept can be edited by hand again. */
  async revoke(tenant: TenantContext) {
    await this.db
      .delete(scimTokens)
      .where(eq(scimTokens.tenantId, tenant.tenantId));
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.update(userGroup).set({ directoryManaged: false, externalId: null }),
    );
    await this.record(tenant, 'scim.token_revoked');
    return { ok: true as const };
  }

  async authenticate(token: string): Promise<ScimCaller | undefined> {
    const [found] = await this.db
      .select()
      .from(scimTokens)
      .where(eq(scimTokens.tokenHash, hash(token)));
    if (!found) return undefined;
    const tenant = await this.tenants.findById(found.tenantId);
    if (!tenant || tenant.status !== 'active') return undefined;
    await this.db
      .update(scimTokens)
      .set({ lastUsedAt: new Date() })
      .where(eq(scimTokens.tenantId, tenant.id));
    return {
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      schemaName: tenant.schemaName,
      userId: found.createdBy,
      actorId: found.createdBy,
      role: 'member',
      roleKey: 'scim',
      permissions: new Set(),
      enabledFeatures: new Set(),
      isSuperAdmin: false,
      sessionType: 'tenant',
    };
  }

  private record(tenant: TenantContext, action: string) {
    return this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action,
    });
  }
}
