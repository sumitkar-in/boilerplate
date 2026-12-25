import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type Redis from 'ioredis';
import { PERMISSION_CATALOG } from '@boilerplate/contracts';
import { assertFound } from '../common/crud/crud.helpers';
import { CORE_DB, type CoreDb } from '../database/database.providers';
import { apiKeys, users } from '../database/schema/core-schema';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { hasPermission } from '../rbac/permissions';
import { REDIS_CLIENT } from '../redis/redis.providers';
import { MemberAccessService } from '../tenants/member-access.service';
import type { TenantContext } from '../tenants/tenant-context';
import { TenantsService } from '../tenants/tenants.service';
import { hashApiKey, newApiKey } from './api-key.token';
import type { CreateApiKeyDto } from './dto/api-key.dto';

const WINDOW_SECONDS = 60;

/** Keys other systems call the API with (ADR 0127). */
@Injectable()
export class ApiKeysService {
  constructor(
    @Inject(CORE_DB) private readonly db: CoreDb,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly tenants: TenantsService,
    private readonly access: MemberAccessService,
    private readonly features: FeatureFlagsService,
    private readonly config: ConfigService,
  ) {}

  list(tenant: TenantContext) {
    return this.db
      .select({
        id: apiKeys.id,
        name: apiKeys.name,
        prefix: apiKeys.prefix,
        permissions: apiKeys.permissions,
        createdBy: users.email,
        createdAt: apiKeys.createdAt,
        expiresAt: apiKeys.expiresAt,
        revokedAt: apiKeys.revokedAt,
        lastUsedAt: apiKeys.lastUsedAt,
      })
      .from(apiKeys)
      .innerJoin(users, eq(users.id, apiKeys.createdBy))
      .where(eq(apiKeys.tenantId, tenant.tenantId))
      .orderBy(desc(apiKeys.createdAt));
  }

  /** The only time the key itself is returned. */
  async create(tenant: TenantContext, dto: CreateApiKeyDto) {
    const catalog: readonly string[] = PERMISSION_CATALOG;
    const refused = dto.permissions.find(
      // Never everything: a key names what it may do.
      (p) =>
        p === '*' ||
        !catalog.includes(p) ||
        !hasPermission(tenant.permissions, p),
    );
    if (refused)
      throw new BadRequestException(`You cannot give a key "${refused}"`);
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (expiresAt && expiresAt.getTime() <= Date.now())
      throw new BadRequestException('The expiry date is in the past');
    const { key, hash, prefix } = newApiKey();
    const [row] = await this.db
      .insert(apiKeys)
      .values({
        tenantId: tenant.tenantId,
        createdBy: tenant.userId,
        name: dto.name.trim(),
        prefix,
        keyHash: hash,
        permissions: dto.permissions,
        expiresAt,
      })
      .returning({ id: apiKeys.id });
    return { id: row.id, key };
  }

  async revoke(tenant: TenantContext, id: string) {
    const [row] = await this.db
      .update(apiKeys)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(apiKeys.id, id),
          eq(apiKeys.tenantId, tenant.tenantId),
          isNull(apiKeys.revokedAt),
        ),
      )
      .returning({ id: apiKeys.id });
    assertFound(row, 'API key');
    return { ok: true as const };
  }

  /** The request context a key stands for; nothing when the key, its maker or its tenant is no longer good. */
  async authenticate(token: string): Promise<TenantContext | undefined> {
    const [found] = await this.db
      .select()
      .from(apiKeys)
      .where(eq(apiKeys.keyHash, hashApiKey(token)))
      .limit(1);
    if (!found || found.revokedAt) return undefined;
    if (found.expiresAt && found.expiresAt.getTime() <= Date.now())
      return undefined;
    const tenant = await this.tenants.findById(found.tenantId);
    if (!tenant || tenant.status !== 'active') return undefined;
    const member = await this.access.resolve(tenant.id, found.createdBy);
    if (!member) return undefined;
    if (!/^tenant_[a-z0-9_]{1,56}$/.test(tenant.schemaName)) return undefined;
    await this.db
      .update(apiKeys)
      .set({ lastUsedAt: new Date() })
      .where(eq(apiKeys.id, found.id));
    return {
      apiKeyId: found.id,
      tenantId: tenant.id,
      tenantSlug: tenant.slug,
      schemaName: tenant.schemaName,
      userId: found.createdBy,
      // A key never ranks above a member: role checks are not a way in.
      role: 'member',
      roleKey: 'api-key',
      permissions: new Set(
        found.permissions.filter((p) => hasPermission(member.permissions, p)),
      ),
      enabledFeatures: await this.features.getEnabledFeatureKeys(tenant.id),
      isSuperAdmin: false,
      sessionType: 'tenant',
    };
  }

  /** Counts a request against the key's own minute. */
  async countRequest(apiKeyId: string) {
    const minute = Math.floor(Date.now() / 1000 / WINDOW_SECONDS);
    const bucket = `api-key:${apiKeyId}:${minute}`;
    const used = await this.redis.incr(bucket);
    if (used === 1) await this.redis.expire(bucket, WINDOW_SECONDS);
    if (used > Number(this.config.getOrThrow('API_KEY_RATE_LIMIT')))
      throw new HttpException(
        'Too many requests for this API key',
        HttpStatus.TOO_MANY_REQUESTS,
      );
  }
}
