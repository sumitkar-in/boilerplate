export const PEOPLE_FEATURE_KEY = "people";

export const PEOPLE_RESOURCES = [
  "profiles",
  "identifiers",
  "history",
  "payroll-status",
  "rules",
  "settings",
] as const;
export type PeopleResource = (typeof PEOPLE_RESOURCES)[number];

export const PEOPLE_ACTIONS = ["read", "create", "update", "delete"] as const;
export type PeopleAction = (typeof PEOPLE_ACTIONS)[number];

/** `people:<resource>:<action>` */
export const peoplePermission = (resource: PeopleResource, action: PeopleAction) =>
  `people:${resource}:${action}` as const;

/** Members read profiles and history; identifiers, bank details, rules and settings stay with admins. */
export const PEOPLE_ROLE_PERMISSIONS = {
  admin: ["people:*"],
  member: ["people:profiles:read", "people:history:read"],
  viewer: ["people:profiles:read"],
} as const;

export const HR_EMPLOYEE_TYPES = [
  "permanent",
  "contract",
  "intern",
  "consultant",
] as const;
export type HrEmployeeType = (typeof HR_EMPLOYEE_TYPES)[number];

export const HR_IDENTIFIER_KINDS = [
  "tax_id",
  "national_id",
  "provident_fund",
  "insurance",
  "bank_account",
  "bank_code",
] as const;
export type HrIdentifierKind = (typeof HR_IDENTIFIER_KINDS)[number];

export const HR_HISTORY_EVENTS = ["join", "leave", "rehire"] as const;
export type HrHistoryEvent = (typeof HR_HISTORY_EVENTS)[number];

export const HR_PAYROLL_STATUSES = ["payroll", "non_payroll"] as const;
export type HrPayrollStatus = (typeof HR_PAYROLL_STATUSES)[number];
