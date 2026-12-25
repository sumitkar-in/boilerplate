import type {
  TaskRuleConditions,
  TaskRuleTrigger,
} from '@boilerplate/contracts';

export type RuleSubject = {
  priority: string;
  type: string;
  labels: string[];
  assigneeIds: string[];
};

export const meets = (task: RuleSubject, c: TaskRuleConditions): boolean =>
  (!c.priority || task.priority === c.priority) &&
  (!c.type || task.type === c.type) &&
  (!c.label || task.labels.includes(c.label)) &&
  (!c.unassigned || !task.assigneeIds.length);

/** Whether something that happened is what a rule waits for. */
export function triggeredBy(
  rule: { trigger: TaskRuleTrigger; triggerStatus: string | null },
  happened: { kind: 'created' | 'status_changed'; toStatus?: string },
): boolean {
  if (rule.trigger !== happened.kind) return false;
  return (
    rule.trigger !== 'status_changed' ||
    !rule.triggerStatus ||
    rule.triggerStatus === happened.toStatus
  );
}

/** A rule never answers its own doing, and a chain of rules ends somewhere. */
export const mayRun = (ruleId: string, chain: string[], maxDepth: number) =>
  chain.length < maxDepth && !chain.includes(ruleId);
