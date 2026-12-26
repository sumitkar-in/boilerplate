import type { TFunction } from "i18next";
import type { AdvancedTableColumn } from "@boilerplate/ui-common";
import type { Ticket } from "./api";

const column = (
  key: string,
  title: string,
  getValue: (row: Ticket) => string,
): AdvancedTableColumn<Ticket> => ({
  key,
  title,
  getValue,
  filterable: false,
  sortable: false,
});

export const ticketColumns = (t: TFunction, staff: boolean) => [
  ...(staff
    ? [column("who", t("helpdesk.employee"), (r) => r.employeeName ?? "")]
    : []),
  column("subject", t("helpdesk.subject"), (r) => r.subject),
  column("kind", t("helpdesk.kind"), (r) => t(`helpdesk.kinds.${r.kind}`)),
  column("status", t("helpdesk.status"), (r) =>
    t(`helpdesk.statuses.${r.status}`),
  ),
  ...(staff
    ? [
        column("priority", t("helpdesk.priority"), (r) =>
          t(`helpdesk.priorities.${r.priority}`),
        ),
      ]
    : []),
  column("due", t("helpdesk.due"), (r) =>
    r.dueAt
      ? `${new Date(r.dueAt).toLocaleString()}${r.overdue ? ` (${t("helpdesk.overdue")})` : ""}`
      : "",
  ),
  column("at", t("helpdesk.raised"), (r) =>
    new Date(r.createdAt).toLocaleDateString(),
  ),
];
