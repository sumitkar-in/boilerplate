import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { leaveEntry, type leaveRequest } from './entities/leave';

/** Name of leave requests in the approval engine. */
export const LEAVE_SUBJECT = 'leave.request';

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
