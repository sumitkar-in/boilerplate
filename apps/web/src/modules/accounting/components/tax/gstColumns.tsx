import type { TFunction } from "i18next";
import type { AdvancedTableColumn } from "@boilerplate/ui-common";

type Row = Record<string, string | number | null>;

/** The server names the columns, so each report shows its own. */
export const gstColumns = (
  columns: readonly string[],
  t: TFunction,
): AdvancedTableColumn<Row>[] =>
  columns.map((key) => ({
    key,
    title: t(`accounting.gst.columns.${key}`),
    sortable: false,
    filterable: false,
    getValue: (row: Row) => String(row[key] ?? ""),
  }));
