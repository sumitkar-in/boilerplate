import type { HelpdeskAccess } from "./api";

/** The server enforces each of these; this only hides what would be refused. */
export const helpdeskTabs = (access: HelpdeskAccess | null | undefined) => [
  "mine",
  "announcements",
  ...(access?.requests ? ["queue", "report"] : []),
  ...(access?.grievances ? ["grievances"] : []),
  ...(access?.announcements ? ["publish"] : []),
];
