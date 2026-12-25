import {
  EXTERNAL_GUEST_ROLE,
  TASK_PROJECT_MEMBER_LIMIT,
} from '@boilerplate/contracts';
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, eq } from 'drizzle-orm';
import { CORE_DB, type CoreDb } from '../../core/database/database.providers';
import {
  tenantMemberships,
  users,
} from '../../core/database/schema/core-schema';
import { userGroup } from '../../core/groups/group.schema';
import { TenantDbService } from '../../core/database/tenant-db.service';
import type { TenantContext } from '../../core/tenants/tenant-context';
import { taskProjectGroup } from './entities/task-project-group';
import type {
  SetTaskProjectGroupDto,
  SetTaskProjectMemberDto,
} from './dto/project.dto';
import { taskProjectMember } from './entities/task-project-member';
import { requireProject } from './task-lookups';

/** Who may work in a private project. Only its managers, owners and admins see or change the list. */
@Injectable()
export class TaskMembersService {
  constructor(
    private readonly tenantDb: TenantDbService,
    @Inject(CORE_DB) private readonly coreDb: CoreDb,
  ) {}

  async list(tenant: TenantContext, projectId: string) {
    const members = await this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId, 'manage');
      return db
        .select()
        .from(taskProjectMember)
        .where(eq(taskProjectMember.projectId, projectId));
    });
    const people = await this.people(tenant);
    const roleOf = new Map(members.map((m) => [m.userId, m.role]));
    return people.map((p) => ({ ...p, role: roleOf.get(p.userId) ?? null }));
  }

  async set(
    tenant: TenantContext,
    projectId: string,
    dto: SetTaskProjectMemberDto,
  ) {
    // Only someone who belongs to this company can be let in.
    if (!(await this.people(tenant)).some((p) => p.userId === dto.userId))
      throw new BadRequestException('That user is not in this company');
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await requireProject(tx, tenant, projectId, 'manage');
        if (dto.role === 'manager' && (await this.isGuest(tenant, dto.userId)))
          throw new BadRequestException('A guest cannot manage a project');
        const members = await tx
          .select()
          .from(taskProjectMember)
          .where(eq(taskProjectMember.projectId, projectId))
          .for('update');
        const known = members.some((m) => m.userId === dto.userId);
        if (!known && members.length >= TASK_PROJECT_MEMBER_LIMIT)
          throw new ConflictException('This project has too many members');
        if (dto.role !== 'manager') this.assertManagerLeft(members, dto.userId);
        await tx
          .insert(taskProjectMember)
          .values({ projectId, ...dto })
          .onConflictDoUpdate({
            target: [taskProjectMember.projectId, taskProjectMember.userId],
            set: { role: dto.role },
          });
      }),
    );
    return { ok: true as const };
  }

  async remove(tenant: TenantContext, projectId: string, userId: string) {
    await this.tenantDb.withTenantDb(tenant, (db) =>
      db.transaction(async (tx) => {
        await requireProject(tx, tenant, projectId, 'manage');
        const members = await tx
          .select()
          .from(taskProjectMember)
          .where(eq(taskProjectMember.projectId, projectId))
          .for('update');
        if (!members.some((m) => m.userId === userId))
          throw new NotFoundException('That user is not a member');
        this.assertManagerLeft(members, userId);
        await tx
          .delete(taskProjectMember)
          .where(
            and(
              eq(taskProjectMember.projectId, projectId),
              eq(taskProjectMember.userId, userId),
            ),
          );
      }),
    );
    return { ok: true as const };
  }

  /** Every group, with the role this project gives it. */
  listGroups(tenant: TenantContext, projectId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId, 'manage');
      return db
        .select({
          groupId: userGroup.id,
          name: userGroup.name,
          role: taskProjectGroup.role,
        })
        .from(userGroup)
        .leftJoin(
          taskProjectGroup,
          and(
            eq(taskProjectGroup.groupId, userGroup.id),
            eq(taskProjectGroup.projectId, projectId),
          ),
        )
        .orderBy(asc(userGroup.name));
    });
  }

  setGroup(
    tenant: TenantContext,
    projectId: string,
    dto: SetTaskProjectGroupDto,
  ) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId, 'manage');
      const [group] = await db
        .select({ id: userGroup.id })
        .from(userGroup)
        .where(eq(userGroup.id, dto.groupId));
      if (!group) throw new BadRequestException('That group does not exist');
      await db
        .insert(taskProjectGroup)
        .values({ projectId, ...dto })
        .onConflictDoUpdate({
          target: [taskProjectGroup.projectId, taskProjectGroup.groupId],
          set: { role: dto.role },
        });
      return { ok: true as const };
    });
  }

  removeGroup(tenant: TenantContext, projectId: string, groupId: string) {
    return this.tenantDb.withTenantDb(tenant, async (db) => {
      await requireProject(db, tenant, projectId, 'manage');
      await db
        .delete(taskProjectGroup)
        .where(
          and(
            eq(taskProjectGroup.projectId, projectId),
            eq(taskProjectGroup.groupId, groupId),
          ),
        );
      return { ok: true as const };
    });
  }

  private async isGuest(tenant: TenantContext, userId: string) {
    const [row] = await this.coreDb
      .select({ roleKey: tenantMemberships.roleKey })
      .from(tenantMemberships)
      .where(
        and(
          eq(tenantMemberships.tenantId, tenant.tenantId),
          eq(tenantMemberships.userId, userId),
        ),
      );
    return row?.roleKey === EXTERNAL_GUEST_ROLE;
  }

  private assertManagerLeft(
    members: Array<{ userId: string; role: string }>,
    leaving: string,
  ) {
    const managers = members.filter((m) => m.role === 'manager');
    if (managers.length === 1 && managers[0].userId === leaving)
      throw new ConflictException('A project needs at least one manager');
  }

  private people(tenant: TenantContext) {
    return this.coreDb
      .select({ userId: users.id, name: users.fullName, email: users.email })
      .from(tenantMemberships)
      .innerJoin(users, eq(users.id, tenantMemberships.userId))
      .where(eq(tenantMemberships.tenantId, tenant.tenantId))
      .orderBy(asc(users.email));
  }
}
