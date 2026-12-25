import type { ReactNode } from "react";
import type { TFunction } from "i18next";
import type { AdvancedTableColumn } from "@boilerplate/ui-common";
import type { WithholdingEntry } from "../../api/withholding";

type Money = (minor: string, currency: string) => ReactNode;

export function withholdingColumns(
  t: TFunction,
  money: Money,
): AdvancedTableColumn<WithholdingEntry>[] {
  const text = (key: "entryDate" | "party" | "sectionCode" | "kind") => ({
    key,
    title: t(`accounting.withholding.columns.${key}`),
    sortable: false,
    filterable: false,
    getValue: (r: WithholdingEntry) =>
      key === "kind" ? r.kind.toUpperCase() : r[key],
  });
  const amount = (key: "baseMinor" | "amountMinor") => ({
    key,
    title: t(`accounting.withholding.columns.${key}`),
    sortable: false,
    filterable: false,
    getValue: (r: WithholdingEntry) => r[key],
    render: (r: WithholdingEntry) => money(r[key], r.currency),
  });
  return [
    text("entryDate"),
    text("party"),
    text("kind"),
    text("sectionCode"),
    amount("baseMinor"),
    amount("amountMinor"),
  ];
}
