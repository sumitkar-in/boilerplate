import type { ReactNode } from "react";
import type { TFunction } from "i18next";
import type { AdvancedTableColumn } from "@boilerplate/ui-common";
import type { EinvoiceRow } from "../../api/einvoices";

type Key = "documentNo" | "date" | "party" | "irn" | "ewaybillNo" | "error";

export function einvoiceColumns(
  t: TFunction,
  actions: (row: EinvoiceRow) => ReactNode,
): AdvancedTableColumn<EinvoiceRow>[] {
  const keys: Key[] = [
    "documentNo",
    "date",
    "party",
    "irn",
    "ewaybillNo",
    "error",
  ];
  return [
    ...keys.map((key) => ({
      key,
      title: t(`accounting.einvoice.columns.${key}`),
      sortable: false,
      filterable: false,
      getValue: (r: EinvoiceRow) => r[key] ?? "",
    })),
    {
      key: "actions",
      title: "",
      sortable: false,
      filterable: false,
      getValue: () => "",
      render: actions,
    },
  ];
}
