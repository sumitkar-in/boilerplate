export const ONBOARDING_FEATURE_KEY = "onboarding";

export const ONBOARDING_TASK_KINDS = [
  "info",
  "document",
  "policy",
  "letter",
  "asset",
  "access",
  "induction",
  "other",
] as const;
export type OnboardingTaskKind = (typeof ONBOARDING_TASK_KINDS)[number];

/** Who a checklist step falls to. `hr` and `it` steps start unassigned. */
export const ONBOARDING_ASSIGNEES = [
  "new_hire",
  "manager",
  "hr",
  "it",
] as const;
export type OnboardingAssignee = (typeof ONBOARDING_ASSIGNEES)[number];

export const ONBOARDING_JOURNEY_STATUSES = [
  "active",
  "completed",
  "cancelled",
] as const;
export type OnboardingJourneyStatus =
  (typeof ONBOARDING_JOURNEY_STATUSES)[number];
export const ONBOARDING_TASK_STATUSES = ["pending", "done", "skipped"] as const;
export type OnboardingTaskStatus = (typeof ONBOARDING_TASK_STATUSES)[number];

export const ONBOARDING_LETTER_KINDS = [
  "offer",
  "appointment",
  "agreement",
  "confirmation",
  "promotion",
  "increment",
  "transfer",
  "warning",
  "experience",
  "relieving",
  "resignation_acceptance",
  "employment_verification",
] as const;
export type OnboardingLetterKind = (typeof ONBOARDING_LETTER_KINDS)[number];
export const ONBOARDING_LETTER_STATUSES = [
  "issued",
  "accepted",
  "withdrawn",
] as const;
export type OnboardingLetterStatus =
  (typeof ONBOARDING_LETTER_STATUSES)[number];
/** Names a letter template may use as {{name}}. */
export const ONBOARDING_LETTER_FIELDS = [
  "employee.name",
  "employee.email",
  "joiningDate",
  "today",
  "company",
  "employee.code",
  "designation",
  "leavingDate",
  "details",
] as const;

export const ONBOARDING_POLICY_KINDS = ["handbook", "policy"] as const;
export type OnboardingPolicyKind = (typeof ONBOARDING_POLICY_KINDS)[number];
export const ONBOARDING_POLICY_STATUSES = [
  "draft",
  "published",
  "retired",
] as const;
export type OnboardingPolicyStatus =
  (typeof ONBOARDING_POLICY_STATUSES)[number];

export const ONBOARDING_REVIEW_DECISIONS = ["approved", "rejected"] as const;
export type OnboardingReviewDecision =
  (typeof ONBOARDING_REVIEW_DECISIONS)[number];

export const ONBOARDING_EVENTS = {
  journeyStarted: "onboarding.journey.started",
  taskAssigned: "onboarding.task.assigned",
} as const;

/** Admins run onboarding; new hires and managers use the self-service routes, which need no grant. */
export const ONBOARDING_ROLE_PERMISSIONS = {
  admin: ["onboarding:*"],
  member: [],
  viewer: [],
} as const;
