import type {
  TaskProjectRole,
  TaskProjectVisibility,
} from '@boilerplate/contracts';

/** Who is asking. A job carries the same three facts into the worker. */
export type Caller = {
  userId: string;
  role: string;
  isSuperAdmin?: boolean;
};

export const ACCESS_LEVELS = ['none', 'view', 'edit', 'manage'] as const;
export type AccessLevel = (typeof ACCESS_LEVELS)[number];

export const seesEveryProject = (caller: Caller) =>
  caller.role === 'owner' || caller.role === 'admin' || !!caller.isSuperAdmin;

const BY_ROLE: Record<TaskProjectRole, AccessLevel> = {
  viewer: 'view',
  member: 'edit',
  manager: 'manage',
};

const RANK: TaskProjectRole[] = ['viewer', 'member', 'manager'];

export const highestRole = (
  roles: TaskProjectRole[],
): TaskProjectRole | undefined =>
  [...roles].sort((a, b) => RANK.indexOf(b) - RANK.indexOf(a))[0];

/** In an open project the tenant's own permissions decide, as before; membership matters in a private one. */
export function accessLevel(
  visibility: TaskProjectVisibility,
  member: TaskProjectRole | undefined,
  caller: Caller,
): AccessLevel {
  if (visibility === 'open' || seesEveryProject(caller)) return 'manage';
  return member ? BY_ROLE[member] : 'none';
}

export const allows = (level: AccessLevel, need: AccessLevel) =>
  ACCESS_LEVELS.indexOf(level) >= ACCESS_LEVELS.indexOf(need);
