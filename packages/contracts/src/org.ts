/**
 * Organisation structure shared by business modules (inventory now, People and accounting later). Not a feature-gated
 * module: branches live in `core/org` (ADR 0089), so there is no feature key, only these permissions.
 */
export const ORG_RESOURCES = ["branches", "user-branches", "company"] as const;
export type OrgResource = (typeof ORG_RESOURCES)[number];

export const ORG_ACTIONS = ["read", "create", "update", "delete"] as const;
export type OrgAction = (typeof ORG_ACTIONS)[number];

/** `org:<resource>:<action>` */
export const orgPermission = (resource: OrgResource, action: OrgAction) =>
  `org:${resource}:${action}` as const;

/**
 * A user holding this permission is never limited to some branches (ADR 0092); admins hold it through `org:*`.
 * Everyone else with rows in `org_user_branches` is restricted to those branches.
 */
export const ORG_BRANCH_ACCESS_BYPASS = orgPermission(
  "user-branches",
  "update",
);

/**
 * Admins manage branches and who may use them; everyone else reads branches (they appear in pickers across modules)
 * but not the assignments of other users.
 */
export const ORG_ROLE_PERMISSIONS = {
  admin: ["org:*"],
  member: [orgPermission("branches", "read")],
  viewer: [orgPermission("branches", "read")],
} as const;

/** A branch is the head office or one of the others. */
export const BRANCH_TYPES = ["head_office", "branch"] as const;
export type BranchType = (typeof BRANCH_TYPES)[number];

/** How the company is constituted. */
export const COMPANY_TYPES = [
  "private_limited",
  "public_limited",
  "opc",
  "section_8",
  "llp",
  "partnership",
  "proprietorship",
  "trust",
  "other",
] as const;
export type CompanyType = (typeof COMPANY_TYPES)[number];

/** Which books the company keeps: accounts alone, or accounts with stock. */
export const BOOKS_TYPES = [
  "accounts_only",
  "accounts_with_inventory",
] as const;
export type BooksType = (typeof BOOKS_TYPES)[number];
