import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../../core/common/audit-log.service';
import { assertFound } from '../../core/common/crud/crud.helpers';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { EventsService } from '../../core/events/events.service';
import { TenantClock } from '../../core/tenants/tenant-clock';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  LockRequestError,
  assertCanCancel,
  assertCanDecide,
  assertNotStale,
} from './domain/lock-request';
import { acLockRequest } from './entities/period-lock';
import { prepareLockChange, type LockChange } from './lock-changes';

type Request = typeof acLockRequest.$inferSelect;

function toChange(r: Request): LockChange {
  const reason = r.reason;
  switch (r.kind) {
    case 'set_through':
      return { kind: r.kind, lockedThrough: r.lockedThrough, reason };
    case 'lock_range':
      return { kind: r.kind, from: r.fromDate!, to: r.toDate!, reason };
    case 'unlock_range':
      return { kind: r.kind, rangeId: r.rangeId!, reason };
    case 'disable_approval':
      return { kind: r.kind, reason };
  }
}

function rules(check: () => void): void {
  try {
    check();
  } catch (e) {
    if (e instanceof LockRequestError) {
      throw e.forbidden
        ? new ForbiddenException(e.message)
        : new ConflictException(e.message);
    }
    throw e;
  }
}

/** Decides lock change requests (ADR 0093). Approving applies the change in the deciding transaction. */
@Injectable()
export class LockRequestsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly events: EventsService,
    private readonly audit: AuditLogService,
    private readonly config: ConfigService,
    private readonly clock: TenantClock,
  ) {}

  async approve(tenant: TenantContext, id: string) {
    const today = await this.clock.today(tenant);
    const applied = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const request = await this.lock(tx, id);
        rules(() => assertCanDecide(this.decision(tenant, request)));
        const prepared = await prepareLockChange(
          tx,
          this.events,
          toChange(request),
          this.config.getOrThrow<number>('REASON_MIN_LENGTH'),
          today,
        );
        if (request.kind === 'set_through') {
          rules(() =>
            assertNotStale(
              request.previousLockedThrough,
              prepared.previousLockedThrough,
            ),
          );
        }
        const done = await prepared.apply({
          maker: request.requestedBy,
          actor: tenant.userId,
        });
        await this.close(tx, tenant, id, 'approved');
        return { ...done, request };
      }),
    );
    await this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      ...applied.audit,
    });
    await this.auditDecision(tenant, applied.request, 'approved');
    return applied.result;
  }

  reject(tenant: TenantContext, id: string, note: string) {
    const min = this.config.getOrThrow<number>('REASON_MIN_LENGTH');
    if (note.trim().length < min)
      throw new BadRequestException(
        `A reason of at least ${min} characters is required`,
      );
    return this.drop(tenant, id, 'rejected', note.trim());
  }

  cancel(tenant: TenantContext, id: string) {
    return this.drop(tenant, id, 'cancelled');
  }

  private async drop(
    tenant: TenantContext,
    id: string,
    status: 'rejected' | 'cancelled',
    note?: string,
  ) {
    const check = status === 'rejected' ? assertCanDecide : assertCanCancel;
    const request = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const current = await this.lock(tx, id);
        rules(() => check(this.decision(tenant, current)));
        await this.close(tx, tenant, id, status, note);
        return current;
      }),
    );
    await this.auditDecision(tenant, request, status);
    return { id, status };
  }

  private async lock(tx: NodePgDatabase, id: string): Promise<Request> {
    const [request] = await tx
      .select()
      .from(acLockRequest)
      .where(eq(acLockRequest.id, id))
      .for('update');
    assertFound(request, 'Lock change request');
    return request;
  }

  private decision(tenant: TenantContext, request: Request) {
    return {
      status: request.status,
      requestedBy: request.requestedBy,
      actorId: tenant.userId,
    };
  }

  private async close(
    tx: NodePgDatabase,
    tenant: TenantContext,
    id: string,
    status: 'approved' | 'rejected' | 'cancelled',
    note?: string,
  ) {
    await tx
      .update(acLockRequest)
      .set({
        status,
        decidedBy: tenant.userId,
        decidedAt: new Date(),
        decisionNote: note ?? null,
      })
      .where(eq(acLockRequest.id, id));
  }

  private auditDecision(
    tenant: TenantContext,
    request: Request,
    status: string,
  ) {
    return this.audit.log({
      tenantId: tenant.tenantId,
      userId: tenant.userId,
      action: `accounting.lock-request.${status}`,
      metadata: {
        id: request.id,
        kind: request.kind,
        requestedBy: request.requestedBy,
      },
    });
  }
}
