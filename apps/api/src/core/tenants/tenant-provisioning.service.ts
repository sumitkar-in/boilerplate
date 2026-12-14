import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Pool } from 'pg';
import { PG_POOL } from '../database/database.providers';
import {
  assertSafeSchemaName,
  applyPendingMigrations,
  toSafeSchemaName,
} from '../database/tenant-migration-runner';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { TenantRolesService } from './tenant-roles.service';
import { TenantsService, type TenantRecord } from './tenants.service';

// dist/core/tenants -> dist/modules (see apps/api/nest-cli.json's "assets"
// entry, which copies modules/**/feature.json and modules/**/migrations
// into dist so this resolves the same way in the dockerized API image,
// which ships dist/ only, as it does under `pnpm dev:api`).
const MODULES_DIR = join(__dirname, '../../modules');
const TENANT_MIGRATIONS_DIR = [
  join(__dirname, '../../../drizzle/tenant'),
  join(__dirname, '../../../../../drizzle/tenant'),
].find((dir) => existsSync(join(dir, '0001_baseline.sql')));
const SAFE_FEATURE_KEY = /^[a-z0-9][a-z0-9-]*$/;

export type AvailableModule = {
  key: string;
  label: string;
  defaultEnabled?: boolean;
};

/**
 * HTTP-triggered counterpart to scripts/database/create-tenant.js
 * (the CLI script) — same schema-creation + migration-application steps,
 * exposed via admin-tenants.controller.ts (SuperAdminGuard) instead of
 * `pnpm tenant:create`. Both paths are kept intentionally parallel; see
 * apps/api/src/core/database/tenant-migration-runner.ts's docblock.
 */
@Injectable()
export class TenantProvisioningService {
  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    private readonly tenantsService: TenantsService,
    private readonly tenantRolesService: TenantRolesService,
    private readonly featureFlagsService: FeatureFlagsService,
  ) {}

  async requireActiveTenantBySlug(slug: string): Promise<TenantRecord> {
    const tenant = await this.tenantsService.findBySlug(slug);
    if (!tenant || tenant.status !== 'active') {
      throw new NotFoundException(`Tenant "${slug}" not found`);
    }
    return tenant;
  }

  /** Reads modules/*\/feature.json — the same set `pnpm tenant:create --features=` accepts. */
  listAvailableModules(): AvailableModule[] {
    if (!existsSync(MODULES_DIR)) return [];
    return readdirSync(MODULES_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .flatMap((entry) => {
        const featureJsonPath = join(MODULES_DIR, entry.name, 'feature.json');
        if (!existsSync(featureJsonPath)) return [];
        const manifest = JSON.parse(readFileSync(featureJsonPath, 'utf8')) as {
          key: string;
          label: string;
          defaultEnabled?: boolean;
        };
        return [
          {
            key: manifest.key,
            label: manifest.label,
            defaultEnabled: manifest.defaultEnabled === true,
          },
        ];
      });
  }

  /** The features a tenant gets: the ones asked for plus every module whose `feature.json` says `defaultEnabled`. */
  withDefaultFeatures(requested: string[]): string[] {
    const defaults = this.listAvailableModules()
      .filter((m) => m.defaultEnabled)
      .map((m) => m.key);
    return [...new Set([...requested, ...defaults])];
  }

  /** A feature key with no module behind it would be flagged on with no tables, so it is refused up front. */
  private assertKnownFeatures(featureKeys: string[]): void {
    const known = new Set(this.listAvailableModules().map((m) => m.key));
    const unknown = featureKeys.filter((k) => !known.has(k));
    if (unknown.length)
      throw new BadRequestException(
        `Unknown feature: ${unknown.map((k) => `"${k}"`).join(', ')}`,
      );
  }

  async provisionTenant(
    slug: string,
    requestedFeatures: string[],
  ): Promise<TenantRecord> {
    if (!TENANT_MIGRATIONS_DIR)
      throw new Error('Tenant baseline migrations are missing');
    if (!/^(?=.*[a-z0-9])[a-z0-9-]{1,56}$/i.test(slug))
      throw new BadRequestException('Invalid tenant slug');
    const features = this.withDefaultFeatures(requestedFeatures);
    this.assertKnownFeatures(features);
    const normalizedSlug = slug.toLowerCase();
    if (await this.tenantsService.findBySlug(normalizedSlug)) {
      throw new BadRequestException(
        `Tenant "${normalizedSlug}" already exists`,
      );
    }
    const schemaName = toSafeSchemaName(randomUUID());

    const tenant = await this.tenantsService.create({
      slug: normalizedSlug,
      schemaName,
    });
    await this.tenantRolesService.seedDefaultRoles(tenant.id);

    const client = await this.pool.connect();
    try {
      await applyPendingMigrations(client, schemaName, TENANT_MIGRATIONS_DIR);
      for (const featureKey of features) {
        assertSafeFeatureKey(featureKey);
        await applyPendingMigrations(
          client,
          schemaName,
          join(MODULES_DIR, featureKey, 'migrations'),
        );
      }
    } finally {
      client.release();
    }

    for (const featureKey of features) {
      await this.featureFlagsService.setEnabled(tenant.id, featureKey, true);
    }

    return tenant;
  }

  async applyFeatureMigrations(
    tenantId: string,
    featureKey: string,
  ): Promise<void> {
    const tenant = await this.tenantsService.findById(tenantId);
    if (!tenant) return;
    this.assertKnownFeatures([featureKey]);
    const client = await this.pool.connect();
    try {
      assertSafeFeatureKey(featureKey);
      await applyPendingMigrations(
        client,
        tenant.schemaName,
        join(MODULES_DIR, featureKey, 'migrations'),
      );
    } finally {
      client.release();
    }
  }

  async deleteTenant(tenantId: string): Promise<void> {
    const client = await this.pool.connect();
    let discard = false;
    let slug: string;
    try {
      await client.query('BEGIN');
      const {
        rows: [tenant],
      } = await client.query<{ slug: string; schema_name: string }>(
        'SELECT slug,schema_name FROM public.tenants WHERE id=$1 FOR UPDATE',
        [tenantId],
      );
      if (!tenant) throw new NotFoundException('Tenant not found');
      slug = tenant.slug;
      assertSafeSchemaName(tenant.schema_name);
      if (!tenant.schema_name.startsWith('tenant_'))
        throw new Error('Invalid tenant schema');
      await client.query(
        "UPDATE public.tenants SET status='suspended' WHERE id=$1",
        [tenantId],
      );
      await client.query(
        'DELETE FROM public.refresh_tokens WHERE tenant_id=$1',
        [tenantId],
      );
      await client.query('DELETE FROM public.invites WHERE tenant_id=$1', [
        tenantId,
      ]);
      await client.query("SET LOCAL app.audit_purge = 'on'");
      await client.query('DELETE FROM public.audit_logs WHERE tenant_id=$1', [
        tenantId,
      ]);
      await client.query(
        'DELETE FROM public.feature_flags WHERE tenant_id=$1',
        [tenantId],
      );
      await client.query(
        'DELETE FROM public.tenant_memberships WHERE tenant_id=$1',
        [tenantId],
      );
      await client.query(
        `DROP SCHEMA IF EXISTS "${tenant.schema_name}" CASCADE`,
      );
      await client.query('DELETE FROM public.tenants WHERE id=$1', [tenantId]);
      await client.query(
        'INSERT INTO public.tenant_deletion_receipts (tenant_id) VALUES ($1)',
        [tenantId],
      );
      await client.query('COMMIT');
    } catch (error) {
      try {
        await client.query('ROLLBACK');
      } catch {
        discard = true;
      }
      throw error;
    } finally {
      client.release(discard);
    }
    await this.tenantsService.invalidateTenant(tenantId, slug);
  }
}

function assertSafeFeatureKey(featureKey: string): void {
  if (!SAFE_FEATURE_KEY.test(featureKey)) {
    throw new BadRequestException(`Unsafe feature key: "${featureKey}"`);
  }
}
