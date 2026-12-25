export interface BillField {
  id: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'select';
  options: string[];
}

export interface BillAnswer {
  label: string;
  value: string;
}

const MAX_VALUE = 200;

function valid(field: BillField, value: string): boolean {
  if (field.type === 'number') return /^-?\d{1,15}(\.\d{1,6})?$/.test(value);
  if (field.type === 'date')
    return (
      /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value))
    );
  if (field.type === 'select') return field.options.includes(value);
  return value.length <= MAX_VALUE;
}

/**
 * The answers given for the fields that exist, in the fields' order. Unknown keys and blanks are dropped;
 * a value that does not fit its field is refused by name.
 */
export function billAnswers(
  fields: BillField[],
  given: Record<string, unknown> | undefined,
): { answers: BillAnswer[]; invalid: string[] } {
  const answers: BillAnswer[] = [];
  const invalid: string[] = [];
  for (const field of fields) {
    const raw = given?.[field.id];
    if (raw === undefined || raw === null || raw === '') continue;
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (value && valid(field, value))
      answers.push({ label: field.label, value });
    else invalid.push(field.label);
  }
  return { answers, invalid };
}
