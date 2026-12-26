import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { CORE_DB, type CoreDb } from '../database/database.providers';
import { tenantMemberships, users } from '../database/schema/core-schema';
import { TenantDbService } from '../database/tenant-db.service';
import type { TenantContext } from '../tenants/tenant-context';
import type { UserGroupDto, UserGroupMembersDto } from './group.dto';
import { userGroup, userGroupMember } from './group.schema';

const MANAGED = 'This group is kept by your identity provider';

/** Groups of this company's users. */
@Injectable()
export class GroupsService {
  constructor(
    private readonly tenantDb: TenantDbService,
    @Inject(CORE_DB) private readonly coreDb: CoreDb,
  ) {}

  async list(tenant: TenantContext) {
    // Someone who has left the company is not shown, or the group could never be saved again.
    const current = new Set((await this.people(tenant)).map((p) => p.userId));
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const groups = await db
        .select()
        .from(userGroup)
        .orderBy(asc(userGroup.name));
      const members = await db.select().from(userGroupMember);
      return groups.map((g) => ({
        id: g.id,
        name: g.name,
        directoryManaged: g.directoryManaged,
        userIds: members
          .filter((m) => m.groupId === g.id && current.has(m.userId))
          .map((m) => m.userId),
      }));
    });
  }

  /** Everyone who could be put in a group. */
  people(tenant: TenantContext) {
    return this.coreDb
      .select({ userId: users.id, name: users.fullName, email: users.email })
      .from(tenantMemberships)
      .innerJoin(users, eq(users.id, tenantMemberships.userId))
      .where(eq(tenantMemberships.tenantId, tenant.tenantId))
      .orderBy(asc(users.email));
  }

  create(tenant: TenantContext, dto: UserGroupDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      const [row] = await db
        .insert(userGroup)
        .values({ name: dto.name })
        .returning();
      return {
        id: row.id,
        name: row.name,
        directoryManaged: false,
        userIds: [],
      };
    });
  }

  rename(tenant: TenantContext, id: string, dto: UserGroupDto) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.assertByHand(db, id);
      const [row] = await db
        .update(userGroup)
        .set({ name: dto.name })
        .where(eq(userGroup.id, id))
        .returning();
      if (!row) throw new NotFoundException('Group not found');
      return { ok: true as const };
    });
  }

  remove(tenant: TenantContext, id: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await this.assertByHand(db, id);
      const [row] = await db
        .delete(userGroup)
        .where(eq(userGroup.id, id))
        .returning();
      if (!row) throw new NotFoundException('Group not found');
      return { ok: true as const };
    });
  }

  async setMembers(
    tenant: TenantContext,
    id: string,
    dto: UserGroupMembersDto,
  ) {
    const known = new Set((await this.people(tenant)).map((p) => p.userId));
    const userIds = [...new Set(dto.userIds)];
    if (userIds.some((u) => !known.has(u)))
      throw new BadRequestException('That user is not in this company');
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        const [group] = await tx
          .select()
          .from(userGroup)
          .where(eq(userGroup.id, id))
          .for('update');
        if (!group) throw new NotFoundException('Group not found');
        if (group.directoryManaged) throw new ConflictException(MANAGED);
        await tx.delete(userGroupMember).where(eq(userGroupMember.groupId, id));
        if (userIds.length)
          await tx
            .insert(userGroupMember)
            .values(userIds.map((userId) => ({ groupId: id, userId })));
      }),
    );
    return { ok: true as const };
  }

  /** What the identity provider keeps would be overwritten by it, so it is not edited here. */
  private async assertByHand(db: NodePgDatabase, id: string) {
    const [group] = await db
      .select({ managed: userGroup.directoryManaged })
      .from(userGroup)
      .where(eq(userGroup.id, id));
    if (group?.managed) throw new ConflictException(MANAGED);
  }
}
