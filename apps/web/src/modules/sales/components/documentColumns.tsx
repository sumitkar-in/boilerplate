import type { ReactNode } from "react";
import type { TFunction } from "i18next";
import type { AdvancedTableColumn } from "@boilerplate/ui-common";
import type { SalesDocument } from "../api";

const plain = { filterable: false, sortable: false } as const;

export const documentColumns = (
  t: TFunction,
  total: (r: SalesDocument) => ReactNode,
): AdvancedTableColumn<SalesDocument>[] => [
  {
    key: "number",
    title: t("sales.number"),
    ...plain,
    getValue: (r) => r.number,
  },
  {
    key: "date",
    title: t("sales.date"),
    ...plain,
    getValue: (r) => r.documentDate,
  },
  {
    key: "total",
    title: t("sales.total"),
    ...plain,
    getValue: (r) => r.totalMinor,
    render: total,
  },
  {
    key: "status",
    title: t("sales.status"),
    ...plain,
    getValue: (r) =>
      [
        t(`sales.statuses.${r.status}`),
        r.status === "open" && r.approval
          ? t(`sales.approvals.${r.approval}`)
          : null,
      ]
        .filter(Boolean)
        .join(" · "),
  },
];
