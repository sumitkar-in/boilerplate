import type { TaskProjectRole } from '@boilerplate/contracts';
import { pgTable, primaryKey, uuid, varchar } from 'drizzle-orm/pg-core';

export const taskProjectGroup = pgTable(
  'task_project_groups',
  {
    projectId: uuid('project_id').notNull(),
    groupId: uuid('group_id').notNull(),
    role: varchar('role', { length: 8 }).notNull().$type<TaskProjectRole>(),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.groupId] })],
);
