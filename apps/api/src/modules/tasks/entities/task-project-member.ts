import type { TaskProjectRole } from '@boilerplate/contracts';
import { pgTable, primaryKey, uuid, varchar } from 'drizzle-orm/pg-core';

export const taskProjectMember = pgTable(
  'task_project_members',
  {
    projectId: uuid('project_id').notNull(),
    userId: uuid('user_id').notNull(),
    role: varchar('role', { length: 8 }).notNull().$type<TaskProjectRole>(),
  },
  (t) => [primaryKey({ columns: [t.projectId, t.userId] })],
);
