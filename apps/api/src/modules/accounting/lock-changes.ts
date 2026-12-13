import { BadRequestException, ConflictException } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { assertFound } from '../../core/common/crud/crud.helpers';
import type { EventsService } from '../../core/events/events.service';
import { todayUtc } from './clock';
import {
  PeriodLockError,
  overlapping,
  validateLockChange,
  validateRange,
  type LockDirection,
} from './domain/period-lock';
import { acPeriodLock, acPeriodLockLog } from './entities/period-lock';
import { acSettings } from './entities/voucher';

export type LockChange =
  | { kind: 'set_through'; lockedThrough: string | null; reason: string }
  | { kind: 'lock_range'; from: string; to: string; reason: string }
  | { kind: 'unlock_range'; rangeId: string; reason: string }
  | { kind: 'disable_approval'; reason: string };

export interface AuditEntry {
  action: string;
  metadata: Record<string, unknown>;
}

export interface Applied {
  result: unknown;
  audit: AuditEntry;
}

/** `maker` asked for the change (recorded on the lock); `actor` is the person whose action applies it. */
export interface Actors {
  maker: string;
  actor: string;
}

export interface Prepared {
  /** The lock date the check saw. */
  previousLockedThrough: string | null;
  apply(actors: Actors): Promise<Applied>;
}

function rules<T>(check: () => T): T {
  try {
    return check();
  } catch (e) {
    if (e instanceof PeriodLockError) throw new BadRequestException(e.message);
    throw e;
  }
}

/**
 * Checks a lock change against the current books and returns how to write it. A direct change and an approved
 * request both come through here, inside one transaction. The settings row is locked for the change, so it
 * waits for postings in flight and postings that start afterwards see the new lock.
 */
export async function prepareLockChange(
  tx: NodePgDatabase,
  events: EventsService,
  change: LockChange,
  minReasonLength: number,
): Promise<Prepared> {
  const [settings] = await tx.select().from(acSettings).for('update');
  const previous = settings?.lockedThrough ?? null;
  const prepared = (apply: Prepared['apply']): Prepared => ({
    previousLockedThrough: previous,
    apply,
  });

  switch (change.kind) {
    case 'set_through': {
      const next = change.lockedThrough;
      const direction: LockDirection = rules(() =>
        validateLockChange({
          previous,
          next,
          today: todayUtc(),
          reason: change.reason,
          minReasonLength,
        }),
      );
      return prepared(async ({ maker, actor }) => {
        await tx
          .update(acSettings)
          .set({ lockedThrough: next })
          .where(eq(acSettings.id, true));
        await tx.insert(acPeriodLockLog).values({
          previousLockedThrough: previous,
          lockedThrough: next,
          reason: change.reason,
          changedBy: maker,
        });
        await events.publish(tx, {
          type: `accounting.period.${direction}`,
          payload: { previous, next },
          actorId: actor,
        });
        return {
          result: { lockedThrough: next },
          audit: {
            action: `accounting.period.${direction}`,
            metadata: { previous, next },
          },
        };
      });
    }
    case 'lock_range': {
      const { from, to } = change;
      rules(() => validateRange({ from, to, today: todayUtc() }));
      const active = await tx
        .select()
        .from(acPeriodLock)
        .where(isNull(acPeriodLock.unlockedAt));
      const clash = overlapping(from, to, active);
      if (clash) {
        throw new ConflictException(
          `The period overlaps the locked period ${clash.fromDate} to ${clash.toDate}`,
        );
      }
      return prepared(async ({ maker, actor }) => {
        const [created] = await tx
          .insert(acPeriodLock)
          .values({
            fromDate: from,
            toDate: to,
            reason: change.reason,
            lockedBy: maker,
          })
          .returning();
        await events.publish(tx, {
          type: 'accounting.period-range.locked',
          payload: { id: created.id, from, to },
          actorId: actor,
        });
        return {
          result: created,
          audit: {
            action: 'accounting.period-range.locked',
            metadata: { id: created.id, from, to },
          },
        };
      });
    }
    case 'unlock_range': {
      if (change.reason.length < minReasonLength) {
        throw new BadRequestException(
          `Reopening a locked period needs a reason of at least ${minReasonLength} characters`,
        );
      }
      const id = change.rangeId;
      const [current] = await tx
        .select()
        .from(acPeriodLock)
        .where(eq(acPeriodLock.id, id))
        .for('update');
      assertFound(current, 'Locked period');
      if (current.unlockedAt) {
        throw new ConflictException('The period is already unlocked');
      }
      return prepared(async ({ maker, actor }) => {
        const [updated] = await tx
          .update(acPeriodLock)
          .set({
            unlockedAt: new Date(),
            unlockedBy: maker,
            unlockReason: change.reason,
          })
          .where(and(eq(acPeriodLock.id, id), isNull(acPeriodLock.unlockedAt)))
          .returning();
        const range = { id, from: updated.fromDate, to: updated.toDate };
        await events.publish(tx, {
          type: 'accounting.period-range.unlocked',
          payload: range,
          actorId: actor,
        });
        return {
          result: updated,
          audit: {
            action: 'accounting.period-range.unlocked',
            metadata: range,
          },
        };
      });
    }
    case 'disable_approval': {
      if (!settings?.lockApprovalRequired) {
        throw new BadRequestException('Approval is already off');
      }
      return prepared(async () => {
        await tx
          .update(acSettings)
          .set({ lockApprovalRequired: false })
          .where(eq(acSettings.id, true));
        return {
          result: { required: false },
          audit: {
            action: 'accounting.period-approval.disabled',
            metadata: {},
          },
        };
      });
    }
  }
}
