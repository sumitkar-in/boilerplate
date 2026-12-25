import {
  APPROVAL_DECIDED_EVENT,
  TASK_TIMESHEET_SUBJECT,
  TASKS_FEATURE_KEY,
} from '@boilerplate/contracts';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { EventRegistry } from '../../../core/events';
import { taskTimesheet } from '../entities/task-time';

/** A rejected week opens again; an approved one stays shut. */
@Injectable()
export class TaskTimesheetHandler implements OnModuleInit {
  constructor(private readonly registry: EventRegistry) {}

  onModuleInit() {
    this.registry.register({
      eventType: APPROVAL_DECIDED_EVENT,
      name: 'tasks.apply-timesheet',
      featureKey: TASKS_FEATURE_KEY,
      handle: async (event, { tx }) => {
        const { subject, subjectId, outcome } = event.payload as {
          subject: string;
          subjectId: string;
          outcome: 'approved' | 'rejected';
        };
        if (subject !== TASK_TIMESHEET_SUBJECT) return;
        await tx
          .update(taskTimesheet)
          .set({ state: outcome, decidedAt: new Date() })
          .where(
            and(
              eq(taskTimesheet.id, subjectId),
              eq(taskTimesheet.state, 'submitted'),
            ),
          );
      },
    });
  }
}
