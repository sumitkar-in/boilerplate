import type { TaskProjectRole } from '@boilerplate/contracts';
import { and, eq, sql, type SQL, type SQLWrapper } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { userGroupMember } from '../../core/groups/group.schema';
import { highestRole } from './domain/access';
import { taskProjectGroup } from './entities/task-project-group';
import { taskProjectMember } from './entities/task-project-member';

/** A person holds a role in a project directly or through a group; `role` narrows to one. */
export function holdsProjectRole(
  projectId: SQLWrapper | string,
  userId: string,
  role?: TaskProjectRole,
): SQL {
  const direct = role ? sql`and ${taskProjectMember.role} = ${role}` : sql``;
  const grouped = role ? sql`and ${taskProjectGroup.role} = ${role}` : sql``;
  return sql`(exists (select 1 from ${taskProjectMember} where ${taskProjectMember.projectId} = ${projectId} and ${taskProjectMember.userId} = ${userId} ${direct})
    or exists (select 1 from ${taskProjectGroup} join ${userGroupMember} on ${userGroupMember.groupId} = ${taskProjectGroup.groupId} where ${taskProjectGroup.projectId} = ${projectId} and ${userGroupMember.userId} = ${userId} ${grouped}))`;
}

/** Everyone with a role in the project, each with their highest. */
export async function projectPeople(db: NodePgDatabase, projectId: string) {
  const direct = await db
    .select({
      userId: taskProjectMember.userId,
      role: taskProjectMember.role,
    })
    .from(taskProjectMember)
    .where(eq(taskProjectMember.projectId, projectId));
  const grouped = await db
    .select({ userId: userGroupMember.userId, role: taskProjectGroup.role })
    .from(taskProjectGroup)
    .innerJoin(
      userGroupMember,
      eq(userGroupMember.groupId, taskProjectGroup.groupId),
    )
    .where(eq(taskProjectGroup.projectId, projectId));
  const roles = new Map<string, TaskProjectRole[]>();
  for (const { userId, role } of [...direct, ...grouped])
    roles.set(userId, [...(roles.get(userId) ?? []), role]);
  return [...roles].map(([userId, held]) => ({
    userId,
    role: highestRole(held)!,
  }));
}

export async function projectRole(
  db: NodePgDatabase,
  projectId: string,
  userId: string,
): Promise<TaskProjectRole | undefined> {
  const [direct] = await db
    .select({ role: taskProjectMember.role })
    .from(taskProjectMember)
    .where(
      and(
        eq(taskProjectMember.projectId, projectId),
        eq(taskProjectMember.userId, userId),
      ),
    );
  const grouped = await db
    .select({ role: taskProjectGroup.role })
    .from(taskProjectGroup)
    .innerJoin(
      userGroupMember,
      eq(userGroupMember.groupId, taskProjectGroup.groupId),
    )
    .where(
      and(
        eq(taskProjectGroup.projectId, projectId),
        eq(userGroupMember.userId, userId),
      ),
    );
  return highestRole([
    ...(direct ? [direct.role] : []),
    ...grouped.map((g) => g.role),
  ]);
}

/** The caller's highest role in each project they hold one in. */
export async function rolesByProject(
  db: NodePgDatabase,
  userId: string,
): Promise<Map<string, TaskProjectRole>> {
  const direct = await db
    .select({
      projectId: taskProjectMember.projectId,
      role: taskProjectMember.role,
    })
    .from(taskProjectMember)
    .where(eq(taskProjectMember.userId, userId));
  const grouped = await db
    .select({
      projectId: taskProjectGroup.projectId,
      role: taskProjectGroup.role,
    })
    .from(taskProjectGroup)
    .innerJoin(
      userGroupMember,
      eq(userGroupMember.groupId, taskProjectGroup.groupId),
    )
    .where(eq(userGroupMember.userId, userId));
  const roles = new Map<string, TaskProjectRole>();
  for (const { projectId, role } of [...direct, ...grouped]) {
    const held = roles.get(projectId);
    roles.set(projectId, highestRole(held ? [held, role] : [role])!);
  }
  return roles;
}
