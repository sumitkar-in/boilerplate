/** The shared approval engine (ADR 0116). It lives in core, so it has permissions but no feature key. */
export const APPROVAL_STATUSES = ["pending", "approved", "rejected", "cancelled"] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

/** Published when a request is approved or rejected; the owning module applies the outcome. */
export const APPROVAL_DECIDED_EVENT = "approvals.request.decided";

/** Approver rules core resolves itself, plus those other modules register. */
export const APPROVER_TYPES = ["user", "role", "reporting_line", "reporting_manager"] as const;
export type ApproverType = (typeof APPROVER_TYPES)[number];

export const APPROVAL_CONDITION_OPS = ["eq", "gte", "lte", "in"] as const;
export type ApprovalConditionOp = (typeof APPROVAL_CONDITION_OPS)[number];

/** Admins design chains and may decide anything but their own; everyone else acts only where assigned. */
export const APPROVALS_ROLE_PERMISSIONS = {
  admin: ["approvals:*"],
  member: [],
  viewer: [],
} as const;

/** Published when approvers are due a reminder or a request is escalated to more of them. */
export const APPROVAL_REMINDER_EVENT = "approvals.request.reminder";
