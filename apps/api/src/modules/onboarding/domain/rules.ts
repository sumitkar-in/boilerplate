import {
  ONBOARDING_LETTER_FIELDS,
  type OnboardingTaskStatus,
} from '@boilerplate/contracts';

const DAY_MS = 86_400_000;

/** A YYYY-MM-DD date moved by whole days. */
export function dueDate(joiningDate: string, dueDays: number): string {
  const ms = Date.parse(`${joiningDate}T00:00:00Z`) + dueDays * DAY_MS;
  return new Date(ms).toISOString().slice(0, 10);
}

/**
 * A journey closes when nothing required is still waiting. One with no required
 * steps closes only when nothing at all is waiting.
 */
export function isFinished(
  tasks: ReadonlyArray<{ isRequired: boolean; status: OnboardingTaskStatus }>,
): boolean {
  const waiting = tasks.filter((t) => t.status === 'pending');
  if (waiting.some((t) => t.isRequired)) return false;
  return tasks.some((t) => t.isRequired) || waiting.length === 0;
}

// No two parts of this can match the same text, so it stays linear on any input.
const FIELD = /\{\{([^{}]*)\}\}/g;

/** Names used by a template that no letter can fill. */
export function unknownFields(body: string): string[] {
  const known = new Set<string>(ONBOARDING_LETTER_FIELDS);
  return [...body.matchAll(FIELD)]
    .map((m) => m[1].trim())
    .filter((name) => !known.has(name));
}

export function renderLetter(
  body: string,
  values: Record<(typeof ONBOARDING_LETTER_FIELDS)[number], string>,
): string {
  return body.replace(
    FIELD,
    (whole, name: string) =>
      (values as Record<string, string>)[name.trim()] ?? whole,
  );
}

/** Fields the template asks for and that have nothing to fill them. */
export function emptyFields(
  body: string,
  values: Record<string, string>,
): string[] {
  return [...new Set([...body.matchAll(FIELD)].map((m) => m[1].trim()))].filter(
    (name) => !values[name],
  );
}
