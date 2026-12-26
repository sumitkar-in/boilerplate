import type { TFunction } from "i18next";
import type { AdvancedTableColumn } from "@boilerplate/ui-common";
import type { Announcement } from "./api";

const column = (
  key: string,
  title: string,
  getValue: (row: Announcement) => string,
): AdvancedTableColumn<Announcement> => ({
  key,
  title,
  getValue,
  filterable: false,
  sortable: false,
});

export const announcementColumns = (t: TFunction) => [
  column("title", t("helpdesk.announcement.title"), (r) => r.title),
  column("from", t("helpdesk.announcement.publishOn"), (r) => r.publishOn),
  column("until", t("helpdesk.announcement.expireOn"), (r) => r.expireOn ?? ""),
];
