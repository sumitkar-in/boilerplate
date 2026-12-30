import { BadRequestException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { desc, eq, sql } from 'drizzle-orm';
import { DEFAULT_LIST_LIMIT } from '../../core/common/crud/crud.helpers';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import { AuditLogService } from '../../core/common/audit-log.service';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { EventsService } from '../../core/events/events.service';
import { hasPermission } from '../../core/rbac/permissions';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  acLockRequest,
  acPeriodLock,
  acPeriodLockLog,
} from './entities/period-lock';
import { acSettings } from './entities/voucher';
import { prepareLockChange, type LockChange } from './lock-changes';

@Injectable()
export class PeriodsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly events: EventsService,
    private readonly audit: AuditLogService,
    private readonly config: ConfigService,
    private readonly clock: TenantClock,
  ) {}

  /** The current lock, the base currency, the change history (newest first) and the change requests. */
  async get(tenant: TenantContext, page: ListQueryDto = {}) {
    const limit = page.limit ?? DEFAULT_LIST_LIMIT;
    const offset = page.offset ?? 0;
    const canApprove = hasPermission(
      tenant.permissions,
      'accounting:periods:approve',
    );
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [settings] = await db.select().from(acSettings);
      const history = await db
        .select()
        .from(acPeriodLockLog)
        .orderBy(desc(acPeriodLockLog.createdAt))
        .limit(limit)
        .offset(offset);
      const [{ historyTotal }] = await db
        .select({ historyTotal: sql<number>`count(*)::int` })
        .from(acPeriodLockLog);
      const [{ requestsTotal }] = await db
        .select({ requestsTotal: sql<number>`count(*)::int` })
        .from(acLockRequest);
      const ranges = await db
        .select()
        .from(acPeriodLock)
        .orderBy(desc(acPeriodLock.fromDate));
      const requests = await db
        .select()
        .from(acLockRequest)
        .orderBy(
          sql`${acLockRequest.status} = 'pending' DESC`,
          desc(acLockRequest.requestedAt),
        )
        .limit(limit)
        .offset(offset);
      return {
        lockedThrough: settings?.lockedThrough ?? null,
        baseCurrency: settings?.baseCurrency ?? null,
        approvalRequired: settings?.lockApprovalRequired ?? false,
        history,
        historyTotal,
        requestsTotal,
        limit,
        offset,
        ranges,
        requests: requests.map((r) => {
          const mine = r.requestedBy === tenant.userId;
          const pending = r.status === 'pending';
          return {
            ...r,
            mine,
            canDecide: pending && !mine && canApprove,
            canCancel: pending && mine,
          };
        }),
      };
    });
  }

  /** Moves the lock date, or raises a request to when approval is on. */
  setLock(
    tenant: TenantContext,
    input: { lockedThrough: string | null; reason?: string },
  ) {
    return this.submit(tenant, {
      kind: 'set_through',
      lockedThrough: input.lockedThrough,
      reason: (input.reason ?? '').trim(),
    });
  }

  /** Locks every date from `from` to `to` (inclusive). Ranges may not overlap while active. */
  lockRange(
    tenant: TenantContext,
    input: { from: string; to: string; reason?: string },
  ) {
    return this.submit(tenant, {
      kind: 'lock_range',
      from: input.from,
      to: input.to,
      reason: (input.reason ?? '').trim(),
    });
  }

  /** Reopens a locked range. A reason is required; the row stays as history. */
  unlockRange(tenant: TenantContext, rangeId: string, reason: string) {
    return this.submit(tenant, {
      kind: 'unlock_range',
      rangeId,
      reason: reason.trim(),
    });
  }

  /** Turning approval on applies at once; turning it off is itself a request (ADR 0093). */
  async setApproval(tenant: TenantContext, required: boolean, reason = '') {
    if (!required) {
      return this.submit(tenant, {
        kind: 'disable_approval',
        reason: reason.trim(),
      });
    }
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [current] = await tx.select().from(acSettings).for('update');
        if (current?.lockApprovalRequired) {
          throw new BadRequestException('Approval is already on');
        }
        await tx
          .update(acSettings)
          .set({ lockApprovalRequired: true })
          .where(eq(acSettings.id, true));
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: 'accounting.period-approval.enabled',
      metadata: {},
    });
    return { required: true };
  }

  /**
   * Checks the change, then either applies it or, when approval is on, records a request and changes nothing.
   */
  private async submit(tenant: TenantContext, change: LockChange) {
    const today = await this.clock.today(tenant);
    const outcome = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const prepared = await prepareLockChange(
          tx,
          this.events,
          change,
          this.config.getOrThrow<number>('REASON_MIN_LENGTH'),
          today,
        );
        const [settings] = await tx.select().from(acSettings);
        if (!settings?.lockApprovalRequired) {
          return prepared.apply({ maker: tenant.userId, actor: tenant.userId });
        }
        const [request] = await tx
          .insert(acLockRequest)
          .values({
            kind: change.kind,
            reason: change.reason,
            requestedBy: tenant.userId,
            previousLockedThrough: prepared.previousLockedThrough,
            ...(change.kind === 'set_through'
              ? { lockedThrough: change.lockedThrough }
              : {}),
            ...(change.kind === 'lock_range'
              ? { fromDate: change.from, toDate: change.to }
              : {}),
            ...(change.kind === 'unlock_range'
              ? { rangeId: change.rangeId }
              : {}),
          })
          .returning();
        return {
          result: { pendingRequestId: request.id },
          audit: {
            action: 'accounting.lock-request.created',
            metadata: { id: request.id, kind: request.kind },
          },
        };
      }),
    );
    // Different database, so after commit: dates and ids only, never the free-text reason.
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      ...outcome.audit,
    });
    return outcome.result;
  }
}
