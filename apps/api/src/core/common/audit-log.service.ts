import { Inject, Injectable, Logger } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { Counter } from 'prom-client';
import { and, desc, eq, gte, ilike, lt, or, sql, type SQL } from 'drizzle-orm';
import { auditConfig } from '../config/audit.config';
import { CORE_DB, type CoreDb } from '../database/database.providers';
import { auditLogs, tenants, users } from '../database/schema/core-schema';

const AUDIT_PAGE_DEFAULT = 50;
const AUDIT_PAGE_MAX = 200;
const DAY_MS = 24 * 60 * 60 * 1000;

export interface AuditTrailFilter {
  userId?: string;
  action?: string;
  /** A module's rows: its own `<key>.` actions and the writes recorded against its routes. */
  moduleKey?: string;
  entity?: string;
  entityId?: string;
  outcome?: 'success' | 'error';
  /** Calendar days, inclusive, in UTC: YYYY-MM-DD. */
  from?: string;
  to?: string;
  search?: string;
  limit?: number;
  offset?: number;
}

export type AuditLogRecord = {
  id: string;
  seq?: number;
  tenantId: string | null;
  tenantSlug: string | null;
  userId: string | null;
  userEmail: string | null;
  action: string;
  entity?: string | null;
  entityId?: string | null;
  outcome?: string;
  metadata: unknown;
  hash?: string | null;
  createdAt: Date;
};

const auditWriteFailures = new Counter({
  name: 'audit_log_write_failures_total',
  help: 'Audit records that could not be stored after every retry. Alert on any increase.',
});

type AuditInput = Parameters<AuditLogService['log']>[0];

@Injectable()
export class AuditLogService {
  private readonly logger = new Logger(AuditLogService.name);

  constructor(
    @Inject(CORE_DB) private readonly db: CoreDb,
    @Inject(auditConfig.KEY)
    private readonly config: ConfigType<typeof auditConfig>,
  ) {}

  /**
   * Stores an audit record for a request that already finished, without failing that request. A failed insert is
   * retried; if every attempt fails the record is counted (`audit_log_write_failures_total`, which should alert)
   * and written, without request data, to the structured error log so it can be replayed from there.
   */
  async logDurably(input: AuditInput): Promise<void> {
    const attempts = Math.max(1, this.config.writeRetries);
    for (let attempt = 1; attempt <= attempts; attempt++) {
      try {
        await this.log(input);
        return;
      } catch (err) {
        if (attempt === attempts) {
          auditWriteFailures.inc();
          this.logger.error({
            msg: 'audit.write_failed',
            attempts,
            error: err instanceof Error ? err.message : String(err),
            record: {
              tenantId: input.tenantId ?? null,
              userId: input.userId ?? null,
              action: input.action,
              entity: input.entity ?? null,
              entityId: input.entityId ?? null,
              outcome: input.outcome ?? 'success',
              at: new Date().toISOString(),
            },
          });
          return;
        }
        await new Promise((r) =>
          setTimeout(r, this.config.writeRetryDelayMs * attempt),
        );
      }
    }
  }

  async log(input: {
    tenantId?: string | null;
    userId?: string;
    action: string;
    metadata?: Record<string, unknown>;
    /** What the action was done to, so a record's history can be found: e.g. `vouchers` and its id. */
    entity?: string;
    entityId?: string;
    outcome?: 'success' | 'error';
  }): Promise<void> {
    await this.db.insert(auditLogs).values({
      tenantId: input.tenantId,
      userId: input.userId,
      action: input.action,
      metadata: input.metadata,
      entity: input.entity?.slice(0, 64),
      entityId: input.entityId?.slice(0, 128),
      outcome: input.outcome ?? 'success',
    });
  }

  /** A tenant's trail with filters and a total, newest first. The platform's own rows are never in it. */
  async page(
    tenantId: string,
    q: AuditTrailFilter,
  ): Promise<{
    rows: AuditLogRecord[];
    total: number;
    limit: number;
    offset: number;
  }> {
    const where = this.conditions(tenantId, q);
    const limit = Math.min(q.limit ?? AUDIT_PAGE_DEFAULT, AUDIT_PAGE_MAX);
    const offset = q.offset ?? 0;
    const [{ total }] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.userId, users.id))
      .where(where);
    const rows = await this.db
      .select({
        id: auditLogs.id,
        seq: auditLogs.seq,
        tenantId: auditLogs.tenantId,
        tenantSlug: tenants.slug,
        userId: auditLogs.userId,
        userEmail: users.email,
        action: auditLogs.action,
        entity: auditLogs.entity,
        entityId: auditLogs.entityId,
        outcome: auditLogs.outcome,
        metadata: auditLogs.metadata,
        hash: auditLogs.hash,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.userId, users.id))
      .leftJoin(tenants, eq(auditLogs.tenantId, tenants.id))
      .where(where)
      .orderBy(desc(auditLogs.seq))
      .limit(limit)
      .offset(offset);
    return { rows: rows as unknown as AuditLogRecord[], total, limit, offset };
  }

  private conditions(tenantId: string, q: AuditTrailFilter) {
    const c: SQL[] = [eq(auditLogs.tenantId, tenantId)];
    if (q.userId) c.push(eq(auditLogs.userId, q.userId));
    if (q.action) c.push(eq(auditLogs.action, q.action));
    if (q.moduleKey)
      c.push(
        or(
          ilike(auditLogs.action, `${q.moduleKey}.%`),
          eq(auditLogs.entity, q.moduleKey),
          ilike(auditLogs.entity, `${q.moduleKey}/%`),
        )!,
      );
    if (q.entity) c.push(eq(auditLogs.entity, q.entity));
    if (q.entityId) c.push(eq(auditLogs.entityId, q.entityId));
    if (q.outcome) c.push(eq(auditLogs.outcome, q.outcome));
    if (q.from)
      c.push(gte(auditLogs.createdAt, new Date(`${q.from}T00:00:00.000Z`)));
    if (q.to)
      c.push(
        lt(
          auditLogs.createdAt,
          new Date(Date.parse(`${q.to}T00:00:00.000Z`) + DAY_MS),
        ),
      );
    if (q.search) {
      const like = `%${q.search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
      c.push(
        or(
          ilike(auditLogs.action, like),
          ilike(auditLogs.entityId, like),
          ilike(users.email, like),
        )!,
      );
    }
    return and(...c);
  }

  /**
   * Re-computes a tenant's chain: each row must name the hash of the one before it and hash to its own stored
   * value. Returns where it first breaks, so an edit or a gap is found, not just suspected.
   */
  async verify(tenantId: string) {
    const result = await this.db.execute(sql`
      WITH ordered AS (
        SELECT a, a.seq, a.hash, a.prev_hash,
               lag(a.hash) OVER (ORDER BY a.seq) AS before
        FROM audit_logs a WHERE a.tenant_id = ${tenantId}
      )
      SELECT count(*)::int AS checked,
             min(seq) FILTER (WHERE
               prev_hash IS DISTINCT FROM coalesce(before, repeat('0', 64))
               OR hash IS DISTINCT FROM audit_row_hash(prev_hash, a)) AS broken_at
      FROM ordered`);
    const row = result.rows[0] as { checked: number; broken_at: string | null };
    return {
      valid: row.broken_at === null,
      checked: row.checked,
      brokenAtSeq: row.broken_at === null ? null : Number(row.broken_at),
    };
  }

  async list(filter?: {
    tenantId?: string;
    userId?: string;
    action?: string;
    limit?: number;
    offset?: number;
  }): Promise<AuditLogRecord[]> {
    const conditions: SQL[] = [];
    if (filter?.tenantId) {
      conditions.push(eq(auditLogs.tenantId, filter.tenantId));
    }
    if (filter?.userId) {
      conditions.push(eq(auditLogs.userId, filter.userId));
    }
    if (filter?.action) {
      conditions.push(eq(auditLogs.action, filter.action));
    }

    return this.db
      .select({
        id: auditLogs.id,
        tenantId: auditLogs.tenantId,
        tenantSlug: tenants.slug,
        userId: auditLogs.userId,
        userEmail: users.email,
        action: auditLogs.action,
        metadata: auditLogs.metadata,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.userId, users.id))
      .leftJoin(tenants, eq(auditLogs.tenantId, tenants.id))

      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(auditLogs.createdAt))
      .limit(filter?.limit ?? 100)
      .offset(filter?.offset ?? 0);
  }

  async listForTenant(tenantId: string): Promise<AuditLogRecord[]> {
    return this.list({ tenantId });
  }

  async findById(id: string): Promise<AuditLogRecord | undefined> {
    const [row] = await this.db
      .select({
        id: auditLogs.id,
        tenantId: auditLogs.tenantId,
        tenantSlug: tenants.slug,
        userId: auditLogs.userId,
        userEmail: users.email,
        action: auditLogs.action,
        metadata: auditLogs.metadata,
        createdAt: auditLogs.createdAt,
      })
      .from(auditLogs)
      .leftJoin(users, eq(auditLogs.userId, users.id))
      .leftJoin(tenants, eq(auditLogs.tenantId, tenants.id))
      .where(eq(auditLogs.id, id))
      .limit(1);
    return row;
  }
}
