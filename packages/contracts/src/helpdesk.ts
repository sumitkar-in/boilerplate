export const HELPDESK_FEATURE_KEY = "helpdesk";

export const HELPDESK_KINDS = ["request", "grievance", "feedback"] as const;
export type HelpdeskKind = (typeof HELPDESK_KINDS)[number];

export const HELPDESK_CATEGORIES = [
  "payroll",
  "leave",
  "attendance",
  "documents",
  "it",
  "workplace",
  "other",
] as const;
export type HelpdeskCategory = (typeof HELPDESK_CATEGORIES)[number];

export const HELPDESK_PRIORITIES = ["low", "normal", "high", "urgent"] as const;
export type HelpdeskPriority = (typeof HELPDESK_PRIORITIES)[number];

export const HELPDESK_STATUSES = [
  "open",
  "in_progress",
  "resolved",
  "closed",
] as const;
export type HelpdeskStatus = (typeof HELPDESK_STATUSES)[number];

/** Admins work requests and feedback. Grievances are deliberately not among their grants. */
export const HELPDESK_ROLE_PERMISSIONS = {
  admin: [
    "helpdesk:requests:read",
    "helpdesk:requests:update",
    "helpdesk:announcements:read",
    "helpdesk:announcements:create",
    "helpdesk:announcements:update",
    "helpdesk:announcements:delete",
  ],
  member: [],
  viewer: [],
} as const;

/** In no default role: the owner has them, and grants them to a custom role. */
export const HELPDESK_GRIEVANCE_PERMISSIONS = [
  "helpdesk:grievances:read",
  "helpdesk:grievances:update",
] as const;
