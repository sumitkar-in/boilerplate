import type { HelpdeskAccess } from "./api";

/** The server enforces each of these; this only hides what would be refused. */
export const helpdeskTabs = (access: HelpdeskAccess | null | undefined) => [
  "mine",
  ...(access?.requests ? ["queue"] : []),
  ...(access?.grievances ? ["grievances"] : []),
];
