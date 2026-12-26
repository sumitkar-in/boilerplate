export const PEOPLE_FEATURE_KEY = "people";

export const PEOPLE_RESOURCES = [
  "profiles",
  "identifiers",
  "personal",
  "documents",
  "document-files",
  "history",
  "payroll-status",
  "rules",
  "settings",
  "notes",
  "job-changes",
  "suspensions",
] as const;
export type PeopleResource = (typeof PEOPLE_RESOURCES)[number];

export const PEOPLE_ACTIONS = ["read", "create", "update", "delete"] as const;
export type PeopleAction = (typeof PEOPLE_ACTIONS)[number];

/** `people:<resource>:<action>` */
export const peoplePermission = (
  resource: PeopleResource,
  action: PeopleAction,
) => `people:${resource}:${action}` as const;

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
  "uan",
  "insurance",
  "bank_account",
  "bank_code",
] as const;
export type HrIdentifierKind = (typeof HR_IDENTIFIER_KINDS)[number];

/** Replacing one of these waits for a second person: salary follows them. */
export const HR_BANK_KINDS = ["bank_account", "bank_code"] as const;
export type HrBankKind = (typeof HR_BANK_KINDS)[number];
/** The approval subject of a pending bank detail change. */
export const HR_BANK_CHANGE_SUBJECT = "people.bank-change";

export const HR_WORK_TIMES = ["full_time", "part_time"] as const;
export type HrWorkTime = (typeof HR_WORK_TIMES)[number];

export const HR_JOB_CHANGE_KINDS = ["transfer", "promotion"] as const;
export type HrJobChangeKind = (typeof HR_JOB_CHANGE_KINDS)[number];

/** Worked out from dates, in this order of precedence: left, suspended, notice, probation, confirmed. */
export const HR_EMPLOYMENT_STATUSES = [
  "left",
  "suspended",
  "notice",
  "probation",
  "confirmed",
] as const;
export type HrEmploymentStatus = (typeof HR_EMPLOYMENT_STATUSES)[number];

export const HR_HISTORY_EVENTS = [
  "join",
  "leave",
  "rehire",
  "transfer",
  "promotion",
  "change",
] as const;
export type HrHistoryEvent = (typeof HR_HISTORY_EVENTS)[number];

export const HR_PAYROLL_STATUSES = ["payroll", "non_payroll"] as const;
export type HrPayrollStatus = (typeof HR_PAYROLL_STATUSES)[number];

export const HR_GENDERS = [
  "female",
  "male",
  "non_binary",
  "undisclosed",
] as const;
export type HrGender = (typeof HR_GENDERS)[number];
export const HR_MARITAL_STATUSES = [
  "single",
  "married",
  "divorced",
  "widowed",
  "undisclosed",
] as const;
export type HrMaritalStatus = (typeof HR_MARITAL_STATUSES)[number];
export const HR_ADDRESS_KINDS = ["current", "permanent"] as const;
export type HrAddressKind = (typeof HR_ADDRESS_KINDS)[number];
export const HR_RELATIONSHIPS = [
  "spouse",
  "child",
  "parent",
  "sibling",
  "friend",
  "other",
] as const;
export type HrRelationship = (typeof HR_RELATIONSHIPS)[number];
export const HR_DOCUMENT_CATEGORIES = [
  "photo",
  "identity",
  "education",
  "experience",
  "contract",
  "letter",
  "certificate",
  "tax_proof",
  "other",
] as const;
export type HrDocumentCategory = (typeof HR_DOCUMENT_CATEGORIES)[number];
export const HR_DOCUMENT_MIME_TYPES = [
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

/** Why an employment ends. */
export const HR_EXIT_KINDS = [
  "resignation",
  "retirement",
  "termination",
  "end_of_contract",
  "death",
  "disablement",
] as const;
export type HrExitKind = (typeof HR_EXIT_KINDS)[number];
