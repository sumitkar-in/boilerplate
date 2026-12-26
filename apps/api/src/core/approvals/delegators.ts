import { and, eq, gt, isNull, lte, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { approvalAssignee, approvalDelegation } from './approvals.schema';

/** The one definition of a delegation in force, for queries and for single checks alike. */
const inForce = sql`${approvalDelegation.revokedAt} is null
  and ${approvalDelegation.startsAt} <= now() and ${approvalDelegation.endsAt} > now()`;

/** Whose approvals this person may decide today. Not transitive: only what was handed to them directly. */
export async function delegatorsOf(db: NodePgDatabase, userId: string) {
  const rows = await db
    .select({ id: approvalDelegation.fromUser })
    .from(approvalDelegation)
    .where(and(eq(approvalDelegation.toUser, userId), inForce));
  return new Set(rows.map((r) => r.id));
}

/** The people standing in for these approvers today. */
export async function delegatesOf(db: NodePgDatabase, userIds: string[]) {
  if (!userIds.length) return [];
  const rows = await db
    .select({ id: approvalDelegation.toUser })
    .from(approvalDelegation)
    .where(
      and(
        sql`${approvalDelegation.fromUser} in ${userIds}`,
        isNull(approvalDelegation.revokedAt),
        lte(approvalDelegation.startsAt, sql`now()`),
        gt(approvalDelegation.endsAt, sql`now()`),
      ),
    );
  return rows.map((r) => r.id);
}

/** SQL: the assignee row is this person's own, or that of somebody who handed their approvals to them. */
export const assigneeIsMe = (userId: string) =>
  sql`(${approvalAssignee.userId} = ${userId} or exists (select 1 from ${approvalDelegation}
    where ${approvalDelegation.fromUser} = ${approvalAssignee.userId}
      and ${approvalDelegation.toUser} = ${userId} and ${inForce}))`;
