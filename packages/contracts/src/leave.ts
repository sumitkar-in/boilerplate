export const LEAVE_FEATURE_KEY = "leave";

export const LEAVE_REQUEST_STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;
export type LeaveRequestStatus = (typeof LEAVE_REQUEST_STATUSES)[number];

/** Admins run leave; everyone else reads the calendar and types, and uses the self-service routes. */
export const LEAVE_ROLE_PERMISSIONS = {
  admin: ["leave:*"],
  member: ["leave:holidays:read", "leave:types:read"],
  viewer: ["leave:holidays:read", "leave:types:read"],
} as const;
