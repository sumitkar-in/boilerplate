import { Injectable } from '@nestjs/common';
import type { HelpdeskKind } from '@boilerplate/contracts';
import { and, count, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { PeopleScope } from '../people';
import { dueAt } from './domain/sla';
import type { SlaDto } from './dto/sla.dto';
import { hrSla, hrTicket } from './entities/tickets';

const REPORTED: HelpdeskKind[] = ['request', 'feedback'];
const SECONDS_PER_HOUR = 3600;

/** The time each priority is given, and how the queue is doing against it. */
@Injectable()
export class SlaService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly scope: PeopleScope,
  ) {}

  targets(tenant: TenantContext) {
    return this.tenantDb.withTenantDb(tenant, (db) => db.select().from(hrSla));
  }

  /** New targets apply to tickets raised, or given a new priority, from now on. */
  async save(tenant: TenantContext, dto: SlaDto) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        for (const { priority, hours } of dto.targets)
          if (hours === undefined)
            await tx.delete(hrSla).where(eq(hrSla.priority, priority));
          else
            await tx
              .insert(hrSla)
              .values({ priority, hours })
              .onConflictDoUpdate({
                target: hrSla.priority,
                set: { hours, updatedAt: new Date() },
              });
      }),
    );
    return this.targets(tenant);
  }

  /** The due time a ticket of this priority raised then would have. */
  async dueFor(
    db: NodePgDatabase,
    priority: (typeof hrTicket.$inferSelect)['priority'],
    raisedAt: Date,
  ) {
    const [target] = await db
      .select()
      .from(hrSla)
      .where(eq(hrSla.priority, priority));
    return dueAt(raisedAt, target?.hours);
  }

  /** Requests and feedback only: grievances are not counted anywhere outside their own queue. */
  async report(tenant: TenantContext) {
    const only = await this.scope.employeeIds(tenant);
    const where = and(
      inArray(hrTicket.kind, REPORTED),
      only ? inArray(hrTicket.employeeId, only) : undefined,
    );
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const by = <T extends 'status' | 'category' | 'priority'>(field: T) =>
        db
          .select({ key: hrTicket[field], count: count() })
          .from(hrTicket)
          .where(where)
          .groupBy(hrTicket[field]);
      const [overdue] = await db
        .select({ count: count() })
        .from(hrTicket)
        .where(
          and(
            where,
            isNull(hrTicket.resolvedAt),
            sql`${hrTicket.dueAt} < now()`,
          ),
        );
      const [hours] = await db
        .select({
          average: sql<
            string | null
          >`round(avg(extract(epoch from ${hrTicket.resolvedAt} - ${hrTicket.createdAt})) / ${SECONDS_PER_HOUR}, 1)`,
        })
        .from(hrTicket)
        .where(where);
      return {
        byStatus: await by('status'),
        byCategory: await by('category'),
        byPriority: await by('priority'),
        overdue: overdue.count,
        averageResolveHours:
          hours.average === null ? null : Number(hours.average),
      };
    });
  }
}
