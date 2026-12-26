export const PERFORMANCE_FEATURE_KEY = "performance";

export const GOAL_KINDS = ["goal", "kpi", "objective", "key_result"] as const;
export type GoalKind = (typeof GOAL_KINDS)[number];

export const GOAL_STATUSES = [
  "active",
  "achieved",
  "missed",
  "cancelled",
] as const;
export type GoalStatus = (typeof GOAL_STATUSES)[number];

export const PERFORMANCE_ROLE_PERMISSIONS = {
  admin: ["performance:*"],
  member: [],
  viewer: [],
} as const;
