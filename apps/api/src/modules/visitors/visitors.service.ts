import { ConflictException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { and, eq, gte, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import type { VisitorSummary } from '@boilerplate/contracts';
import { assertFound, listAndCount } from '../../core/common/crud/crud.helpers';
import type { ListQueryConfig } from '../../core/common/query/list-query.builder';
import type { ListQueryDto } from '../../core/common/query/list-query.dto';
import type { EnvSchema } from '../../core/config';
import { TenantDbService } from '../../core/database/tenant-db.service';
import { NumberingService } from '../../core/numbering';
import type { TenantContext } from '../../core/tenants/tenant-context';
import {
  isEditable,
  VISIT_TRANSITIONS,
  type VisitAction,
} from './domain/visit-rules';
import { CreateVisitorDto } from './dto/create-visitor.dto';
import { UpdateVisitorDto } from './dto/update-visitor.dto';
import { visitor } from './entities/visitor';
import { VisitorHostService } from './visitor-host.service';

const BADGE_SERIES = 'visitor.badge';

const listConfig: ListQueryConfig = {
  fields: {
    name: visitor.name,
    email: visitor.email,
    phone: visitor.phone,
    company: visitor.company,
    hostName: visitor.hostName,
    status: visitor.status,
    badgeNumber: visitor.badgeNumber,
    expectedAt: visitor.expectedAt,
    entryTime: visitor.entryTime,
    exitTime: visitor.exitTime,
    createdAt: visitor.createdAt,
  },
  searchFields: [
    'name',
    'email',
    'phone',
    'company',
    'hostName',
    'badgeNumber',
  ],
  defaultSort: { field: 'createdAt', direction: 'desc' },
};

@Injectable()
export class VisitorService {
  constructor(
    private readonly tenantDb: TenantDbService,
    private readonly numbering: NumberingService,
    private readonly hosts: VisitorHostService,
    private readonly config: ConfigService<EnvSchema, true>,
  ) {}

  findAll(tenant: TenantContext, query: ListQueryDto = {}) {
    return this.tenantDb.withTenantDb(tenant, (db) =>
      listAndCount(db, visitor, query, listConfig),
    );
  }

  async findOne(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.select().from(visitor).where(eq(visitor.id, id)).limit(1),
    );
    return assertFound(row, 'Visitor');
  }

  async summary(tenant: TenantContext, since: string): Promise<VisitorSummary> {
    const count = (status: string) =>
      sql<number>`count(*) filter (where ${visitor.status} = ${status})::int`;
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .select({
          expected: count('expected'),
          inside: count('checked_in'),
          checkedOut: sql<number>`count(*) filter (where ${and(
            eq(visitor.status, 'checked_out'),
            gte(visitor.exitTime, new Date(since)),
          )})::int`,
        })
        .from(visitor),
    );
    return row;
  }

  /** Pre-registers when `expectedAt` is given; otherwise the visitor is at the desk and is checked in. */
  async create(tenant: TenantContext, dto: CreateVisitorDto) {
    const host = await this.hosts.resolve(
      tenant,
      dto.hostEmployeeId,
      dto.hostName,
    );
    const walkIn = !dto.expectedAt;
    const row = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [inserted] = await tx
          .insert(visitor)
          .values({
            ...dto,
            ...host,
            ...(walkIn && (await this.arrival(tx))),
          })
          .returning();
        return inserted;
      }),
    );
    if (walkIn) await this.hosts.notifyArrival(tenant, row);
    return row;
  }

  async update(tenant: TenantContext, id: string, dto: UpdateVisitorDto) {
    const current = await this.findOne(tenant, id);
    if (!isEditable(current.status)) {
      throw new ConflictException('A closed visit cannot be changed');
    }
    if (dto.expectedAt !== undefined && current.status !== 'expected') {
      throw new ConflictException('This visitor has already arrived');
    }
    const host =
      dto.hostEmployeeId !== undefined || dto.hostName !== undefined
        ? await this.hosts.resolve(tenant, dto.hostEmployeeId, dto.hostName)
        : {};
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .update(visitor)
        .set({ ...dto, ...host, updatedAt: new Date() })
        // The status check is repeated here so a concurrent check-out wins.
        .where(and(eq(visitor.id, id), eq(visitor.status, current.status)))
        .returning(),
    );
    if (!row)
      throw new ConflictException('The visit changed, reload and retry');
    return row;
  }

  async transition(tenant: TenantContext, id: string, action: VisitAction) {
    const { from, to } = VISIT_TRANSITIONS[action];
    const row = await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const now = new Date();
        // Claims the row first, so two desks cannot both check the same visitor in.
        const [moved] = await tx
          .update(visitor)
          .set({
            status: to,
            updatedAt: now,
            ...(action === 'checkOut' && { exitTime: now }),
          })
          .where(and(eq(visitor.id, id), eq(visitor.status, from)))
          .returning();
        if (!moved || action !== 'checkIn') return moved;
        const [arrived] = await tx
          .update(visitor)
          .set(await this.arrival(tx))
          .where(eq(visitor.id, id))
          .returning();
        return arrived;
      }),
    );
    if (!row) {
      const current = await this.findOne(tenant, id);
      throw new ConflictException(
        `Not allowed for a visit that is ${current.status.replace('_', ' ')}`,
      );
    }
    if (action === 'checkIn') await this.hosts.notifyArrival(tenant, row);
    return row;
  }

  async remove(tenant: TenantContext, id: string) {
    const [row] = await this.tenantDb.withTenantDb(tenant, (db) =>
      db
        .delete(visitor)
        .where(eq(visitor.id, id))
        .returning({ id: visitor.id }),
    );
    assertFound(row, 'Visitor');
    return { ok: true };
  }

  /** What a check-in records: the time and the next badge number. */
  private async arrival(tx: NodePgDatabase) {
    const badge = await this.numbering.next(tx, BADGE_SERIES, '', {
      prefix: this.config.get('VISITOR_BADGE_PREFIX', { infer: true }),
      padding: this.config.get('VISITOR_BADGE_PADDING', { infer: true }),
    });
    return {
      status: 'checked_in' as const,
      entryTime: new Date(),
      badgeNumber: badge.formatted,
    };
  }
}
