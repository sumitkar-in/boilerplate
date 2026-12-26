import type { ApprovalConditionOp, ApproverType } from '@boilerplate/contracts';

export type Context = Record<string, string | number | null | undefined>;

export type Condition = {
  field: string;
  op: ApprovalConditionOp;
  value: string | number | string[];
};

export type ApproverRule = {
  /** `project_managers` is set by the tasks module for one request; tenants cannot put it in a chain. */
  type: ApproverType | 'project_managers';
  projectId?: string;
  userId?: string;
  roleKey?: string;
  /** For `reporting_manager`: 1 is the direct manager. */
  level?: number;
};

export type Step = {
  approver: ApproverRule;
  /** The step is skipped unless all of these hold. */
  when?: Condition[];
  remindAfterHours?: number;
  escalateAfterHours?: number;
  escalateTo?: ApproverRule;
};

export type Chain = {
  priority: number;
  conditions: Condition[];
  steps: Step[];
};

/** Used when a tenant has set up no chain: anyone above the person in the reporting line. */
export const DEFAULT_STEPS: readonly Step[] = [
  { approver: { type: 'reporting_line' } },
];

function holds({ field, op, value }: Condition, context: Context): boolean {
  const actual = context[field];
  if (actual === null || actual === undefined) return false;
  if (op === 'in')
    return Array.isArray(value) && value.includes(String(actual));
  if (op === 'eq') return String(actual) === String(value);
  const [a, b] = [Number(actual), Number(value)];
  return op === 'gte' ? a >= b : a <= b;
}

export const matches = (
  conditions: Condition[] | undefined,
  context: Context,
): boolean => (conditions ?? []).every((c) => holds(c, context));

/** The highest-priority matching chain; among equals the more specific one. */
export function pickChain<C extends Chain>(
  chains: C[],
  context: Context,
): C | undefined {
  return chains
    .filter((c) => matches(c.conditions, context))
    .sort(
      (a, b) =>
        b.priority - a.priority || b.conditions.length - a.conditions.length,
    )[0];
}

/** The steps this request has to pass, never fewer than the default. */
export function stepsFor(chain: Chain | undefined, context: Context): Step[] {
  const steps = chain?.steps.filter((s) => matches(s.when, context)) ?? [];
  return steps.length ? steps : [...DEFAULT_STEPS];
}
