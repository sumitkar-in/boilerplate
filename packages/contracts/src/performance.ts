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

export const REVIEW_CADENCES = [
  "annual",
  "half_yearly",
  "quarterly",
  "other",
] as const;
export type ReviewCadence = (typeof REVIEW_CADENCES)[number];

/** open: being written. pending: waiting for approval. released: the employee can read it. */
export const REVIEW_STATUSES = [
  "open",
  "pending",
  "approved",
  "released",
] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export const ASSESSOR_KINDS = ["self", "manager", "peer", "report"] as const;
export type AssessorKind = (typeof ASSESSOR_KINDS)[number];

export type RatingLevel = { score: number; label: string };
export type Competency = { id: string; name: string };
export type Rating = { competencyId: string; score: number };

export const PERFORMANCE_REVIEW_SUBJECT = "performance.review";

export const PERFORMANCE_ROLE_PERMISSIONS = {
  admin: ["performance:*"],
  member: [],
  viewer: [],
} as const;
