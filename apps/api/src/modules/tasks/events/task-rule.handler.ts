import { TASK_EVENTS, TASKS_FEATURE_KEY } from '@boilerplate/contracts';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { EventRegistry } from '../../../core/events';
import { TaskRuleEngine } from '../task-rule-engine.service';

type Payload = {
  taskId: string;
  toStatus?: string;
  ruleChain?: string[];
};

@Injectable()
export class TaskRuleHandler implements OnModuleInit {
  constructor(
    private readonly registry: EventRegistry,
    private readonly engine: TaskRuleEngine,
  ) {}

  onModuleInit() {
    const on = (
      eventType: string,
      name: string,
      kind: 'created' | 'status_changed',
    ) =>
      this.registry.register({
        eventType,
        name,
        featureKey: TASKS_FEATURE_KEY,
        handle: async (event, { tx, tenant }) => {
          const { taskId, toStatus, ruleChain } = event.payload as Payload;
          // An update that left the status alone is no change of status.
          if (kind === 'status_changed' && !toStatus) return;
          await this.engine.onEvent(tx, tenant, event.id, {
            kind,
            taskId,
            toStatus,
            chain: ruleChain ?? [],
          });
        },
      });
    on(TASK_EVENTS.created, 'tasks.rules-on-created', 'created');
    on(TASK_EVENTS.updated, 'tasks.rules-on-updated', 'status_changed');
  }
}
