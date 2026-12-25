export const PAYROLL_TABS = [
  "my-pay",
  "my-tax",
  "my-claims",
  "runs",
  "pay",
  "components",
  "structures",
  "adjustments",
  "claims",
  "bonus",
  "commission",
  "weekly",
  "perquisites",
  "declarations",
  "returns",
  "settings",
] as const;

/** Tabs everyone has; the rest are for payroll administrators. */
export const OWN_TABS: readonly string[] = ["my-pay", "my-tax", "my-claims"];
