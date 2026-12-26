/** Reading what identity providers send. Pure, and lenient about the ways they differ. */
export class ScimInputError extends Error {
  constructor(
    message: string,
    readonly scimType: 'invalidFilter' | 'invalidValue' | 'invalidSyntax',
  ) {
    super(message);
  }
}

export interface ScimFilter {
  attribute: string;
  value: string;
}

/** Only `attribute eq "value"`. Anything else is refused, never ignored: ignoring it would list everyone. */
export function parseFilter(
  filter: unknown,
  allowed: readonly string[],
): ScimFilter | undefined {
  if (filter === undefined || filter === '') return undefined;
  const match =
    typeof filter === 'string' &&
    /^\s*([a-z.]+)\s+eq\s+"([^"]*)"\s*$/i.exec(filter);
  const attribute =
    match && allowed.find((a) => a.toLowerCase() === match[1].toLowerCase());
  if (!match || !attribute)
    throw new ScimInputError('This filter is not supported', 'invalidFilter');
  return { attribute, value: match[2] };
}

export function parseBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  const text = typeof value === 'string' ? value.toLowerCase() : '';
  if (text === 'true' || text === 'false') return text === 'true';
  throw new ScimInputError('Expected true or false', 'invalidValue');
}

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

export function parseText(value: unknown, name: string): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string' || value.length > 255)
    throw new ScimInputError(
      `${name} must be text of at most 255 characters`,
      'invalidValue',
    );
  return value;
}

export interface ScimUserInput {
  userName?: string;
  displayName?: string;
  externalId?: string;
  active?: boolean;
}

export function parseUser(body: unknown): ScimUserInput {
  const source = record(body);
  return {
    userName: parseText(source.userName, 'userName')?.trim().toLowerCase(),
    displayName:
      parseText(source.displayName, 'displayName') ??
      parseText(record(source.name).formatted, 'name.formatted'),
    externalId: parseText(source.externalId, 'externalId'),
    active:
      source.active === undefined ? undefined : parseBoolean(source.active),
  };
}

interface Operation {
  op: 'add' | 'remove' | 'replace';
  path: string;
  value: unknown;
}

function operations(body: unknown): Operation[] {
  const list = record(body).Operations;
  if (!Array.isArray(list))
    throw new ScimInputError('Operations are required', 'invalidSyntax');
  return list.map((item) => {
    const { op, path, value } = record(item);
    const kind = typeof op === 'string' ? op.toLowerCase() : '';
    if (kind !== 'add' && kind !== 'remove' && kind !== 'replace')
      throw new ScimInputError('Unknown operation', 'invalidSyntax');
    return { op: kind, path: typeof path === 'string' ? path : '', value };
  });
}

/** A change to a person. Attributes this application does not keep are left alone. */
export function parseUserPatch(body: unknown): ScimUserInput {
  const changes: Record<string, unknown> = {};
  for (const { op, path, value } of operations(body)) {
    if (op === 'remove') continue;
    if (path) changes[path] = value;
    else Object.assign(changes, record(value));
  }
  if (changes['name.formatted'] !== undefined)
    changes.name = { formatted: changes['name.formatted'] };
  return parseUser(changes);
}

export interface ScimGroupChange {
  displayName?: string;
  externalId?: string;
  /** The whole membership, when it is being replaced. */
  members?: string[];
  add: string[];
  remove: string[];
}

export function parseMembers(value: unknown): string[] {
  const list = Array.isArray(value) ? value : [value];
  return list.map((item) => {
    const id = record(item).value;
    if (typeof id !== 'string')
      throw new ScimInputError('Each member needs a value', 'invalidValue');
    return id;
  });
}

export function parseGroupPatch(body: unknown): ScimGroupChange {
  const change: ScimGroupChange = { add: [], remove: [] };
  for (const { op, path, value } of operations(body)) {
    const one = /^members\[value eq "([^"]+)"\]$/i.exec(path);
    if (one && op === 'remove') change.remove.push(one[1]);
    else if (path.toLowerCase() === 'members') {
      if (op === 'add') change.add.push(...parseMembers(value));
      else if (op === 'replace') change.members = parseMembers(value);
      else if (value === undefined) change.members = [];
      else change.remove.push(...parseMembers(value));
    } else if (op !== 'remove') {
      const source = path ? { [path]: value } : record(value);
      change.displayName =
        parseText(source.displayName, 'displayName') ?? change.displayName;
      change.externalId =
        parseText(source.externalId, 'externalId') ?? change.externalId;
      if (source.members !== undefined)
        change.members = parseMembers(source.members);
    }
  }
  return change;
}

export function parsePage(
  query: Record<string, unknown>,
  largest: number,
): { startIndex: number; count: number } {
  const number = (value: unknown, otherwise: number) => {
    const n = Number(value ?? otherwise);
    return Number.isInteger(n) ? n : otherwise;
  };
  return {
    startIndex: Math.max(1, number(query.startIndex, 1)),
    count: Math.min(largest, Math.max(0, number(query.count, largest))),
  };
}
