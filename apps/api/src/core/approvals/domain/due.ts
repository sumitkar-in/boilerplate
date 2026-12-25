import type { Step } from './chain';

const HOUR_MS = 3_600_000;

export type Due = 'escalate' | 'remind' | undefined;

/** What a waiting step needs now. Each happens at most once per step; escalation wins. */
export function dueAction(
  step: Step,
  startedAt: Date,
  now: Date,
  done: ReadonlySet<string>,
): Due {
  const hours = (now.getTime() - startedAt.getTime()) / HOUR_MS;
  if (
    step.escalateTo &&
    step.escalateAfterHours &&
    hours >= step.escalateAfterHours &&
    !done.has('escalate')
  )
    return 'escalate';
  if (
    step.remindAfterHours &&
    hours >= step.remindAfterHours &&
    !done.has('remind') &&
    !done.has('escalate')
  )
    return 'remind';
  return undefined;
}
