export const HR_TABS = [
  "me",
  "employees",
  "departments",
  "profiles",
  "designations",
  "grades",
  "job-roles",
  "business-units",
  "teams",
  "org-chart",
  "headcount",
  "exits",
  "rules",
] as const;

/** Set-up lists that only administrators work with. */
export const HR_ADMIN_TABS = new Set<string>([
  "designations",
  "grades",
  "job-roles",
  "business-units",
  "rules",
  "exits",
]);
