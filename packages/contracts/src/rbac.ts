import { ACCOUNTING_ROLE_PERMISSIONS } from "./accounting";
import { APPROVALS_ROLE_PERMISSIONS } from "./approvals";
import { ASSETS_ROLE_PERMISSIONS } from "./assets";
import {
  HELPDESK_GRIEVANCE_PERMISSIONS,
  HELPDESK_ROLE_PERMISSIONS,
} from "./helpdesk";
import { LOANS_ROLE_PERMISSIONS } from "./loans";
import { LEAVE_ROLE_PERMISSIONS } from "./leave";
import { ONBOARDING_ROLE_PERMISSIONS } from "./onboarding";
import {
  ATTENDANCE_COLLECTOR_PERMISSIONS,
  ATTENDANCE_ROLE_PERMISSIONS,
} from "./attendance";
import { PEOPLE_ROLE_PERMISSIONS } from "./people";
import { PERFORMANCE_ROLE_PERMISSIONS } from "./performance";
import { PAYROLL_ROLE_PERMISSIONS } from "./payroll";
import { CRM_ROLE_PERMISSIONS } from "./crm";
import { INVENTORY_ROLE_PERMISSIONS } from "./inventory";
import { ORG_ROLE_PERMISSIONS } from "./org";
import { RETAIL_ROLE_PERMISSIONS } from "./retail";
import { SALES_ROLE_PERMISSIONS } from "./sales";

export const TENANT_ROLE_KEYS = ["owner", "admin", "member", "viewer"] as const;

export type TenantRole = (typeof TENANT_ROLE_KEYS)[number];

export const ROLE_RANK: Record<TenantRole, number> = {
  owner: 3,
  admin: 2,
  member: 1,
  viewer: 0,
};

export const DEFAULT_ROLE_PERMISSIONS: Record<TenantRole, readonly string[]> = {
  owner: ["*"],
  admin: [
    "tenant:settings:read",
    "tenant:settings:update",
    "tenant:members:read",
    "tenant:members:create",
    "tenant:members:update",
    "tenant:members:delete",
    "tenant:roles:read",
    "tenant:roles:create",
    "tenant:roles:update",
    "tenant:roles:delete",
    "modules:*",
    ...CRM_ROLE_PERMISSIONS.admin,
    ...ACCOUNTING_ROLE_PERMISSIONS.admin,
    ...ORG_ROLE_PERMISSIONS.admin,
    ...INVENTORY_ROLE_PERMISSIONS.admin,
    ...ASSETS_ROLE_PERMISSIONS.admin,
    ...LOANS_ROLE_PERMISSIONS.admin,
    ...PEOPLE_ROLE_PERMISSIONS.admin,
    ...PAYROLL_ROLE_PERMISSIONS.admin,
    ...RETAIL_ROLE_PERMISSIONS.admin,
    ...SALES_ROLE_PERMISSIONS.admin,
    ...LEAVE_ROLE_PERMISSIONS.admin,
    ...ONBOARDING_ROLE_PERMISSIONS.admin,
    ...ATTENDANCE_ROLE_PERMISSIONS.admin,
    ...APPROVALS_ROLE_PERMISSIONS.admin,
    ...HELPDESK_ROLE_PERMISSIONS.admin,
    ...PERFORMANCE_ROLE_PERMISSIONS.admin,
  ],
  member: [
    "tenant:settings:read",
    "modules:read",
    "modules:create",
    "modules:update",
    "modules:delete",
    ...CRM_ROLE_PERMISSIONS.member,
    ...ACCOUNTING_ROLE_PERMISSIONS.member,
    ...ORG_ROLE_PERMISSIONS.member,
    ...INVENTORY_ROLE_PERMISSIONS.member,
    ...ASSETS_ROLE_PERMISSIONS.member,
    ...LOANS_ROLE_PERMISSIONS.member,
    ...PEOPLE_ROLE_PERMISSIONS.member,
    ...RETAIL_ROLE_PERMISSIONS.member,
    ...SALES_ROLE_PERMISSIONS.member,
    ...LEAVE_ROLE_PERMISSIONS.member,
    ...ATTENDANCE_ROLE_PERMISSIONS.member,
  ],
  viewer: [
    "tenant:settings:read",
    "modules:read",
    ...CRM_ROLE_PERMISSIONS.viewer,
    ...ACCOUNTING_ROLE_PERMISSIONS.viewer,
    ...ORG_ROLE_PERMISSIONS.viewer,
    ...INVENTORY_ROLE_PERMISSIONS.viewer,
    ...ASSETS_ROLE_PERMISSIONS.viewer,
    ...LOANS_ROLE_PERMISSIONS.viewer,
    ...PEOPLE_ROLE_PERMISSIONS.viewer,
    ...RETAIL_ROLE_PERMISSIONS.viewer,
    ...SALES_ROLE_PERMISSIONS.viewer,
    ...LEAVE_ROLE_PERMISSIONS.viewer,
    ...ATTENDANCE_ROLE_PERMISSIONS.viewer,
  ],
};

/**
 * A preset for the counter: bill, take payment and look things up. No returns, purchases, settings or books.
 * A role key rather than a rank, so it counts as `member` wherever rank is checked. Mirrored in
 * drizzle/core/0026_cashier_role.sql.
 */
export const CASHIER_ROLE_PERMISSIONS: readonly string[] = [
  "tenant:settings:read",
  "org:branches:read",
  "retail:bills:read",
  "retail:bills:create",
  "retail:settings:read",
  "inventory:items:read",
  "inventory:warehouses:read",
  "inventory:categories:read",
  "accounting:parties:read",
  "accounting:parties:create",
  "accounting:tax-codes:read",
];

/**
 * An outside person: refused by every route that does not say it is for guests (`@GuestAccess()`), and limited in
 * Tasks to the projects they are added to. The key is reserved so a tenant's own "guest" role is never affected.
 */
export const EXTERNAL_GUEST_ROLE = "external-guest";

export const DEFAULT_TENANT_ROLES = [
  {
    key: "owner",
    name: "Owner",
    description: "Full tenant administration access",
    permissions: DEFAULT_ROLE_PERMISSIONS.owner,
    isSystem: true,
  },
  {
    key: "admin",
    name: "Admin",
    description: "Manage tenant settings, users, and module data",
    permissions: DEFAULT_ROLE_PERMISSIONS.admin,
    isSystem: true,
  },
  {
    key: "member",
    name: "Member",
    description: "Create and manage module data",
    permissions: DEFAULT_ROLE_PERMISSIONS.member,
    isSystem: true,
  },
  {
    key: "viewer",
    name: "Viewer",
    description: "Read-only access to tenant module data",
    permissions: DEFAULT_ROLE_PERMISSIONS.viewer,
    isSystem: true,
  },
  {
    key: "cashier",
    name: "Cashier",
    description: "Bill and take payment at the counter",
    permissions: CASHIER_ROLE_PERMISSIONS,
    isSystem: true,
  },
  {
    key: EXTERNAL_GUEST_ROLE,
    name: "Guest",
    description:
      "An outside person who sees only the projects they are added to",
    permissions: [] as readonly string[],
    isSystem: true,
  },
] as const;

/**
 * Every permission string known to the default role matrix, for building
 * a custom-role editor's checkbox list (e.g. RolesSettingsPage). New
 * modules/permissions should be added to DEFAULT_ROLE_PERMISSIONS above —
 * this catalog derives from it rather than duplicating the list.
 */
export const PERMISSION_CATALOG: readonly string[] = Array.from(
  new Set([
    ...Object.values(DEFAULT_ROLE_PERMISSIONS).flat(),
    // Grantable to custom roles, though no default role carries them.
    ...HELPDESK_GRIEVANCE_PERMISSIONS,
    ...ATTENDANCE_COLLECTOR_PERMISSIONS,
  ]),
).sort();

/**
 * Rank-based role check — "does this role have at least admin-level
 * access", not an exact match. Mirrors RolesGuard's ROLE_RANK comparison
 * on the backend (core/common/guards/roles.guard.ts) so the frontend
 * never hardcodes `role === 'owner' || role === 'admin'` checks that can
 * drift from the actual role hierarchy.
 */
export function meetsMinimumRole(
  role: TenantRole | null | undefined,
  minimum: TenantRole,
): boolean {
  if (!role) return false;
  return ROLE_RANK[role] >= ROLE_RANK[minimum];
}

export function hasPermission(
  permissions: ReadonlySet<string>,
  required: string,
): boolean {
  if (permissions.has("*") || permissions.has(required)) return true;
  const [resource] = required.split(":");
  return permissions.has(`${resource}:*`);
}

export function toLegacyTenantRole(roleKey: string): TenantRole {
  if (roleKey === EXTERNAL_GUEST_ROLE) return "viewer";
  if (roleKey === "owner" || roleKey === "admin" || roleKey === "viewer") {
    return roleKey;
  }
  return "member";
}

export const USER_GROUP_NAME_LENGTH = 120;
export const USER_GROUP_MEMBER_LIMIT = 500;
