export const HR_TABS = [
  "me",
  "employees",
  "departments",
  "profiles",
  "designations",
  "grades",
  "rules",
] as const;

/** Set-up lists that only administrators work with. */
export const HR_ADMIN_TABS = new Set<string>([
  "designations",
  "grades",
  "rules",
]);
