export const PAYROLL_FEATURE_KEY = "payroll";

export const PAYROLL_RESOURCES = [
  "components",
  "structures",
  "assignments",
  "runs",
  "adjustments",
  "rules",
  "settings",
  "declarations",
  "returns",
] as const;
export type PayrollResource = (typeof PAYROLL_RESOURCES)[number];

/** `approve` posts a run to the books, `lock` freezes it, and `export` releases the bank payment file; all are separate from `run` (prepare). */
export const PAYROLL_ACTIONS = [
  "read",
  "create",
  "update",
  "delete",
  "run",
  "approve",
  "lock",
  "export",
] as const;
export type PayrollAction = (typeof PAYROLL_ACTIONS)[number];

/** `payroll:<resource>:<action>` */
export const payrollPermission = (
  resource: PayrollResource,
  action: PayrollAction,
) => `payroll:${resource}:${action}` as const;

/** Salary data is sensitive: only admins see or change any of it. Members and viewers get nothing here. */
export const PAYROLL_ROLE_PERMISSIONS = {
  admin: ["payroll:*"],
  member: [] as string[],
  viewer: [] as string[],
} as const;

export const PAYROLL_COMPONENT_KINDS = [
  "earning",
  "deduction",
  "employer",
] as const;
export const PAYROLL_COMPONENT_CALCS = [
  "fixed",
  "formula",
  "statutory",
] as const;
export const PAYROLL_STATUTORY_CODES = [
  "pf_employee",
  "pf_employer",
  "eps_employer",
  "edli_employer",
  "pf_admin",
  "esi_employee",
  "esi_employer",
  "pt",
  "lwf_employee",
  "lwf_employer",
  "bonus",
  "gratuity",
  "tds",
] as const;
export type PayrollStatutoryCode = (typeof PAYROLL_STATUTORY_CODES)[number];

export const PAYROLL_RUN_KINDS = [
  "regular",
  "supplementary",
  "settlement",
] as const;
export const PAYROLL_RUN_STATUSES = ["draft", "approved", "locked"] as const;
export type PayrollRunStatus = (typeof PAYROLL_RUN_STATUSES)[number];
export const PAYROLL_ADJUSTMENT_KINDS = [
  "arrear",
  "reimbursement",
  "recovery",
  "incentive",
  "commission",
  "bonus",
] as const;
export const PAYROLL_TDS_REGIMES = ["new", "old"] as const;

/** The skill categories minimum wages are notified for. */
export const PAYROLL_WAGE_CATEGORIES = [
  "unskilled",
  "semiskilled",
  "skilled",
  "highlyskilled",
] as const;
export type PayrollWageCategory = (typeof PAYROLL_WAGE_CATEGORIES)[number];

/** Outbox event names other modules may listen to. */
export const PAYROLL_EVENTS = {
  approved: "payroll.run.approved",
  locked: "payroll.run.locked",
} as const;

/** Benefits given other than in money, which are taxed as pay. */
export const PAYROLL_PERQUISITE_KINDS = [
  "accommodation",
  "car",
  "loan",
  "meals",
  "gifts",
  "stock",
  "club",
  "utilities",
  "other",
] as const;

/** Ways employment ends that payroll treats differently from an ordinary leaving. */
export const PAYROLL_EXIT_REASONS = ["death", "disablement"] as const;
export type PayrollExitReason = (typeof PAYROLL_EXIT_REASONS)[number];
