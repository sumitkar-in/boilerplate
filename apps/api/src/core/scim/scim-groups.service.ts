import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isUUID } from 'class-validator';
import { and, asc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { AuditLogService } from '../common/audit-log.service';
import { scimLimits } from '../config/scim.config';
import { CORE_DB, type CoreDb } from '../database/database.providers';
import { scimUsers, tenantMemberships } from '../database/schema/core-schema';
import { TenantDbService } from '../database/tenant-db.service';
import { userGroup, userGroupMember } from '../groups/group.schema';
import {
  parseFilter,
  parsePage,
  type ScimGroupChange,
} from './domain/scim-request';
import type { ScimCaller } from './scim-token.service';

const FILTERS = ['displayName', 'externalId'] as const;

/** The directory sees and changes only the groups it made. */
@Injectable()
export class ScimGroupsService {
  constructor(
    @Inject(CORE_DB) private readonly coreDb: CoreDb,
    private readonly tenantDb: TenantDbService,
    private readonly audit: AuditLogService,
  ) {}

  list(caller: ScimCaller, query: Record<string, unknown>) {
    const filter = parseFilter(query.filter, FILTERS);
    const page = parsePage(query, scimLimits().pageSize);
    const condition = and(
      eq(userGroup.directoryManaged, true),
      filter?.attribute === 'displayName'
        ? sql`lower(${userGroup.name}) = lower(${filter.value})`
        : undefined,
      filter?.attribute === 'externalId'
        ? eq(userGroup.externalId, filter.value)
        : undefined,
    ) as SQL;
    return this.tenantDb.withTenantDb(caller, async (db) => {
      const all = await db
        .select()
        .from(userGroup)
        .where(condition)
        .orderBy(asc(userGroup.name));
      const rows = all.slice(
        page.startIndex - 1,
        page.startIndex - 1 + page.count,
      );
      return {
        schemas: ['urn:ietf:params:scim:api:messages:2.0:ListResponse'],
        totalResults: all.length,
        startIndex: page.startIndex,
        itemsPerPage: rows.length,
        Resources: await this.resources(db, rows),
      };
    });
  }

  get(caller: ScimCaller, id: string) {
    return this.tenantDb.withTenantDb(caller, async (db) =>
      this.one(db, await this.find(db, id)),
    );
  }

  async create(caller: ScimCaller, change: ScimGroupChange) {
    const name = change.displayName?.trim();
    if (!name || name.length > 120)
      throw new BadRequestException(
        'displayName of at most 120 characters is required',
      );
    const members = await this.people(caller, change.members ?? []);
    const created = await this.tenantDb.withTenantDb(caller, (db) =>
      db.transaction(async (tx) => {
        const [taken] = await tx
          .select({ id: userGroup.id })
          .from(userGroup)
          .where(sql`lower(${userGroup.name}) = lower(${name})`);
        if (taken)
          throw new ConflictException(
            'A group with that name already exists here',
          );
        const [group] = await tx
          .insert(userGroup)
          .values({
            name,
            externalId: change.externalId,
            directoryManaged: true,
          })
          .returning();
        await this.join(tx, group.id, members);
        return this.one(tx, group);
      }),
    );
    await this.record(caller, 'scim.group_created', created.id);
    return created;
  }

  async update(caller: ScimCaller, id: string, change: ScimGroupChange) {
    const name = change.displayName?.trim();
    if (name !== undefined && (!name || name.length > 120))
      throw new BadRequestException(
        'displayName of at most 120 characters is required',
      );
    const members =
      change.members && (await this.people(caller, change.members));
    const added = await this.people(caller, change.add);
    const updated = await this.tenantDb.withTenantDb(caller, (db) =>
      db.transaction(async (tx) => {
        const group = await this.find(tx, id);
        const set = {
          ...(name && { name }),
          ...(change.externalId !== undefined && {
            externalId: change.externalId,
          }),
        };
        if (Object.keys(set).length)
          await tx.update(userGroup).set(set).where(eq(userGroup.id, id));
        if (members) {
          await tx
            .delete(userGroupMember)
            .where(eq(userGroupMember.groupId, id));
          await this.join(tx, id, members);
        }
        await this.join(tx, id, added);
        const gone = change.remove.filter((u) => isUUID(u));
        if (gone.length)
          await tx
            .delete(userGroupMember)
            .where(
              and(
                eq(userGroupMember.groupId, id),
                inArray(userGroupMember.userId, gone),
              ),
            );
        return this.one(tx, { ...group, ...set });
      }),
    );
    await this.record(caller, 'scim.group_updated', id);
    return updated;
  }

  async remove(caller: ScimCaller, id: string) {
    await this.tenantDb.withTenantDb(caller, async (db) => {
      await this.find(db, id);
      await db.delete(userGroup).where(eq(userGroup.id, id));
    });
    await this.record(caller, 'scim.group_removed', id);
  }

  /** Only members of this company can be put in one of its groups. */
  private async people(caller: ScimCaller, ids: string[]) {
    const wanted = [...new Set(ids)];
    if (!wanted.length) return [];
    if (!wanted.every((id) => isUUID(id)))
      throw new BadRequestException('A member is not in this company');
    const found = await this.coreDb
      .select({ userId: tenantMemberships.userId })
      .from(tenantMemberships)
      .where(
        and(
          eq(tenantMemberships.tenantId, caller.tenantId),
          inArray(tenantMemberships.userId, wanted),
        ),
      );
    // Someone switched off keeps their group places, so a list read back may still name them.
    const off = await this.coreDb
      .select({ userId: scimUsers.userId })
      .from(scimUsers)
      .where(
        and(
          eq(scimUsers.tenantId, caller.tenantId),
          inArray(scimUsers.userId, wanted),
        ),
      );
    if (new Set([...found, ...off].map((r) => r.userId)).size !== wanted.length)
      throw new BadRequestException('A member is not in this company');
    return wanted;
  }

  private async join(db: NodePgDatabase, groupId: string, ids: string[]) {
    if (ids.length)
      await db
        .insert(userGroupMember)
        .values(ids.map((userId) => ({ groupId, userId })))
        .onConflictDoNothing();
  }

  private async find(db: NodePgDatabase, id: string) {
    const [row] = isUUID(id)
      ? await db
          .select()
          .from(userGroup)
          .where(
            and(eq(userGroup.id, id), eq(userGroup.directoryManaged, true)),
          )
      : [];
    if (!row) throw new NotFoundException('Group not found');
    return row;
  }

  private async one(db: NodePgDatabase, group: typeof userGroup.$inferSelect) {
    return (await this.resources(db, [group]))[0];
  }

  private async resources(
    db: NodePgDatabase,
    groups: (typeof userGroup.$inferSelect)[],
  ) {
    const members = groups.length
      ? await db
          .select()
          .from(userGroupMember)
          .where(
            inArray(
              userGroupMember.groupId,
              groups.map((g) => g.id),
            ),
          )
      : [];
    return groups.map((group) => ({
      schemas: ['urn:ietf:params:scim:schemas:core:2.0:Group'],
      id: group.id,
      externalId: group.externalId ?? undefined,
      displayName: group.name,
      members: members
        .filter((m) => m.groupId === group.id)
        .map((m) => ({ value: m.userId })),
      meta: { resourceType: 'Group' },
    }));
  }

  private record(caller: ScimCaller, action: string, groupId: string) {
    return this.audit.log({
      tenantId: caller.tenantId,
      userId: caller.actorId,
      action,
      entity: 'user_groups',
      entityId: groupId,
    });
  }
}
