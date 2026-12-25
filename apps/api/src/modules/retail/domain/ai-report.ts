/** The model chooses a query; it never supplies a figure, and dates are worked out here. */

export const PERIODS = [
  'today',
  'yesterday',
  'this_month',
  'last_month',
  'this_year',
  'last_year',
  'last_30_days',
  'custom',
] as const;

const DAY_MS = 86_400_000;
const iso = (year: number, month: number, date: number) =>
  new Date(Date.UTC(year, month, date)).toISOString().slice(0, 10);

/** The dates of a named period as of `today`; nothing for a custom one. */
export function periodRange(period: string, today: string) {
  const now = new Date(`${today}T00:00:00Z`);
  const [y, m, d] = [now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()];
  const back = (n: number) =>
    new Date(now.getTime() - n * DAY_MS).toISOString().slice(0, 10);
  const ranges: Record<string, [string, string]> = {
    today: [today, today],
    yesterday: [back(1), back(1)],
    this_month: [iso(y, m, 1), iso(y, m, d)],
    last_month: [iso(y, m - 1, 1), iso(y, m, 0)],
    this_year: [iso(y, 0, 1), today],
    last_year: [iso(y - 1, 0, 1), iso(y - 1, 11, 31)],
    last_30_days: [back(29), today],
  };
  const range = Object.hasOwn(ranges, period) ? ranges[period] : null;
  return range && { from: range[0], to: range[1] };
}

export function reportSchema(groups: Record<string, readonly string[]>) {
  return {
    type: 'object',
    properties: {
      kind: { type: 'string', enum: Object.keys(groups) },
      groupBy: {
        type: 'array',
        items: {
          type: 'string',
          enum: [...new Set(Object.values(groups).flat())],
        },
      },
      period: { type: 'string', enum: [...PERIODS] },
      from: { type: 'string' },
      to: { type: 'string' },
    },
    required: ['kind', 'groupBy', 'period'],
  };
}

export function reportPrompt(
  groups: Record<string, readonly string[]>,
  today: string,
) {
  const kinds = Object.entries(groups)
    .map(([kind, by]) => `- ${kind}: may be grouped by ${by.join(', ')}`)
    .join('\n');
  return [
    'You turn a question about a shop into a report query. Answer with JSON only.',
    `Today is ${today}.`,
    'Reports and their groupings:',
    kinds,
    `"period" is one of ${PERIODS.join(', ')}. Use this_month when no period is named.`,
    'Only for period "custom" give "from" and "to" as YYYY-MM-DD.',
    'Examples:',
    'Q: best selling products last month',
    'A: {"kind":"sales","groupBy":["product"],"period":"last_month"}',
    'Q: what did we buy from each supplier this year',
    'A: {"kind":"purchases","groupBy":["supplier"],"period":"this_year"}',
    'Q: cash and UPI collected yesterday',
    'A: {"kind":"payments","groupBy":["mode"],"period":"yesterday"}',
    'Q: tax by rate from 1 April 2026 to 30 June 2026',
    'A: {"kind":"tax","groupBy":["rate"],"period":"custom","from":"2026-04-01","to":"2026-06-30"}',
  ].join('\n');
}

/** The model's answer as a query, with only groupings the report has. Nothing when it is not usable. */
export function readQuery(
  text: string,
  groups: Record<string, readonly string[]>,
  maxGroups: number,
  today: string,
) {
  let raw: {
    kind?: unknown;
    groupBy?: unknown;
    period?: unknown;
    from?: unknown;
    to?: unknown;
  };
  try {
    raw = JSON.parse(text) as typeof raw;
  } catch {
    return null;
  }
  const { kind, period } = raw ?? {};
  if (typeof kind !== 'string' || !Object.hasOwn(groups, kind)) return null;
  const named = typeof period === 'string' ? periodRange(period, today) : null;
  const { from, to } = named ?? raw;
  if (typeof from !== 'string' || typeof to !== 'string') return null;
  const asked = Array.isArray(raw.groupBy) ? raw.groupBy : [];
  const by = [...new Set(asked)]
    .filter((g): g is string => groups[kind].includes(g as string))
    .slice(0, maxGroups);
  return { kind, from, to, ...(by.length ? { groupBy: by.join(',') } : {}) };
}

/** True when every number in the text is one of the numbers in the facts it was written from. */
export function onlyKnownNumbers(text: string, facts: string): boolean {
  const numbers = (s: string) =>
    [...(s.match(/\d[\d,]*(\.\d+)?/g) ?? [])].map((n: string) =>
      Number(n.replaceAll(',', '')),
    );
  const known = new Set(numbers(facts));
  return numbers(text).every((n) => known.has(n));
}
