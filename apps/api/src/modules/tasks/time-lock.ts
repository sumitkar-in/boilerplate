import { ConflictException } from '@nestjs/common';
import { and, eq, gt, inArray, lte, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { addDays } from './domain/week';
import { taskTimesheet } from './entities/task-time';

/** One person's time and timesheets change one at a time, until the transaction ends. */
export const lockTimeOf = (tx: NodePgDatabase, userId: string) =>
  tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`task-time:${userId}`}, 0))`,
  );

/** Time in a week that was sent or approved is part of that record. By range, so a changed week start still holds. */
export async function assertDayOpen(
  tx: NodePgDatabase,
  userId: string,
  day: string,
) {
  await lockTimeOf(tx, userId);
  const [closed] = await tx
    .select({ state: taskTimesheet.state })
    .from(taskTimesheet)
    .where(
      and(
        eq(taskTimesheet.userId, userId),
        inArray(taskTimesheet.state, ['submitted', 'approved']),
        lte(taskTimesheet.weekStart, day),
        gt(taskTimesheet.weekStart, addDays(day, -7)),
      ),
    );
  if (closed)
    throw new ConflictException(
      `The timesheet for that week is ${closed.state}`,
    );
}
