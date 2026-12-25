export const LEAVE_FEATURE_KEY = "leave";

export const LEAVE_REQUEST_STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;
export type LeaveRequestStatus = (typeof LEAVE_REQUEST_STATUSES)[number];

/** Admins run leave; everyone else reads the calendar and types, and uses the self-service routes. */
export const LEAVE_ROLE_PERMISSIONS = {
  admin: ["leave:*"],
  member: ["leave:holidays:read", "leave:types:read"],
  viewer: ["leave:holidays:read", "leave:types:read"],
} as const;

/** Leave amounts are integers in thousandths of a day, so fractional accrual (1.25 a month) is exact. */
export const LEAVE_UNITS_PER_DAY = 1000;

export const LEAVE_ENTRY_KINDS = [
  "allocation",
  "accrual",
  "carry_forward",
  "expiry",
  "encashment",
  "taken",
  "reversal",
] as const;
export type LeaveEntryKind = (typeof LEAVE_ENTRY_KINDS)[number];

export const LEAVE_ACCRUAL_KINDS = ["monthly", "yearly"] as const;
export type LeaveAccrualKind = (typeof LEAVE_ACCRUAL_KINDS)[number];
