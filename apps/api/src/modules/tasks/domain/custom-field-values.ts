import type { TaskCustomFieldType } from '@boilerplate/contracts';

export interface FieldDefinition {
  fieldKey: string;
  label: string;
  type: TaskCustomFieldType;
  options: string[];
}

export class CustomFieldError extends Error {}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

function assertValid(field: FieldDefinition, value: string): void {
  const fail = (expected: string) => {
    throw new CustomFieldError(`"${field.label}" must be ${expected}`);
  };
  if (field.type === 'number' && !Number.isFinite(Number(value)))
    fail('a number');
  if (
    field.type === 'date' &&
    !(ISO_DATE.test(value) && !Number.isNaN(Date.parse(value)))
  )
    fail('a date (YYYY-MM-DD)');
  if (field.type === 'select' && !field.options.includes(value))
    fail(`one of: ${field.options.join(', ')}`);
}

/**
 * Drops unknown keys and empty values. Only values that differ from `before` are validated, so an old value that no
 * longer matches its definition does not block unrelated edits.
 */
export function cleanCustomFields(
  definitions: readonly FieldDefinition[],
  values: Record<string, unknown>,
  before: Record<string, string> = {},
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const field of definitions) {
    const raw = values[field.fieldKey];
    if (typeof raw !== 'string' && typeof raw !== 'number') continue;
    const value = String(raw).trim();
    if (!value) continue;
    if (value !== before[field.fieldKey]) assertValid(field, value);
    result[field.fieldKey] = value;
  }
  return result;
}
