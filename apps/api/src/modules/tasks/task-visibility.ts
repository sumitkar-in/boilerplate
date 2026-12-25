import { and, eq, or, sql, type SQL } from 'drizzle-orm';
import { seesEveryProject, type Caller } from './domain/access';
import { task } from './entities/task';
import { taskProject } from './entities/task-project';
import { taskViewer } from './entities/task-viewer';
import { holdsProjectRole } from './project-roles';

/**
 * Which tasks exist for this caller. Every read of one task and every list of tasks goes through here, so the two
 * can never disagree. Undefined means all of them.
 */
export function visibleTasks(caller: Caller): SQL | undefined {
  if (seesEveryProject(caller)) return undefined;
  const me = caller.userId;
  const inProject = or(
    sql`not exists (select 1 from ${taskProject} where ${taskProject.id} = ${task.projectId} and ${taskProject.visibility} = 'private')`,
    holdsProjectRole(task.projectId, me),
  );
  const past = or(
    eq(task.restricted, false),
    eq(task.createdBy, me),
    sql`exists (select 1 from ${taskViewer} where ${taskViewer.taskId} = ${task.id} and ${taskViewer.userId} = ${me})`,
    holdsProjectRole(task.projectId, me, 'manager'),
  );
  return and(inProject, past);
}
