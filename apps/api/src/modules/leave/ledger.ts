import { sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { leaveEntry, type leaveRequest } from './entities/leave';

/** Name of leave requests in the approval engine. */
export const LEAVE_SUBJECT = 'leave.request';
export const COMP_OFF_SUBJECT = 'leave.comp-off';
export const HOLIDAY_SUBJECT = 'leave.holiday-claim';

export async function postEntry(
  tx: NodePgDatabase,
  request: typeof leaveRequest.$inferSelect,
  kind: 'taken' | 'reversal',
  units: number,
  userId: string,
) {
  await tx.insert(leaveEntry).values({
    employeeId: request.employeeId,
    leaveTypeId: request.leaveTypeId,
    leaveYear: request.leaveYear,
    units,
    kind,
    requestId: request.id,
    createdBy: userId,
  });
}

/** Serialises changes to one employee's balances, so two cannot both spend the same leave. */
export async function lockEmployeeLeave(
  tx: NodePgDatabase,
  employeeId: string,
) {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(current_schema() || ':leave:' || ${employeeId}, 0))`,
  );
}
