import { ConflictException, Injectable } from '@nestjs/common';
import { count, ne } from 'drizzle-orm';
import { AuditLogService } from '../../core/common/audit-log.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { EventRegistry, EventsService } from '../../core/events';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { acSystemLedger } from './entities/settings-maps';
import { acSettings } from './entities/voucher';
import { acVoucherType } from './entities/voucher-type';
import { acVoucherDraft } from './entities/voucher-draft';
import { PostingSources } from './posting-sources';
import { CHART_PRESET } from './rules/presets/chart-default';

const VOUCHER_KINDS = [
  'journal',
  'payment',
  'receipt',
  'contra',
  'sales',
  'purchase',
] as const;
const FAILED_SHOWN = 100;

/** What stops other modules posting here, and events that failed to arrive. */
@Injectable()
export class IntegrationService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly events: EventsService,
    private readonly registry: EventRegistry,
    private readonly audit: AuditLogService,
    private readonly sources: PostingSources,
  ) {}

  async status(tenant: TenantContext) {
    const handlers = this.registry.handlersOf('accounting');
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [settings] = await db
        .select({ currency: acSettings.baseCurrency })
        .from(acSettings);
      const kinds = new Set(
        (
          await db
            .select({
              kind: acVoucherType.kind,
              active: acVoucherType.isActive,
            })
            .from(acVoucherType)
        )
          .filter((t) => t.active)
          .map((t) => t.kind),
      );
      const roles = new Set(
        (
          await db.select({ role: acSystemLedger.role }).from(acSystemLedger)
        ).map((r) => r.role),
      );
      const drafts = await db
        .select({ status: acVoucherDraft.status, n: count() })
        .from(acVoucherDraft)
        .where(ne(acVoucherDraft.status, 'posted'))
        .groupBy(acVoucherDraft.status);
      const sources: Array<{ module: string; missing: string[] }> = [];
      for (const source of this.sources.all())
        if (tenant.enabledFeatures.has(source.moduleKey))
          sources.push({
            module: source.moduleKey,
            missing: await source.missing(db),
          });
      return {
        unposted: drafts.filter((d) => d.status !== 'cancelled'),
        sources,
        baseCurrency: settings?.currency ?? null,
        missingVoucherKinds: VOUCHER_KINDS.filter((k) => !kinds.has(k)),
        missingSystemLedgers: Object.keys(CHART_PRESET.data.roleNatures).filter(
          (r) => !roles.has(r),
        ),
        failedEvents: await this.events.failed(db, handlers, FAILED_SHOWN),
      };
    });
  }

  async retry(tenant: TenantContext, id: string) {
    const handlers = this.registry.handlersOf('accounting');
    const done = await this.tenantDb.withTenantDb(tenant, (db) =>
      this.events.requeue(db, id, handlers),
    );
    if (!done)
      throw new ConflictException('Only an event that was given up is retried');
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.integration.event_retried',
      metadata: { eventId: id },
    });
    return { id };
  }
}
