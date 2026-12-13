import type { AdvancedTableColumn } from "@boilerplate/ui-common";

/** A plain text column: no client-side filtering or sorting. */
export const col = <T>(
  key: string,
  title: string,
  v: (r: T) => string,
): AdvancedTableColumn<T> => ({
  key,
  title,
  filterable: false,
  sortable: false,
  getValue: v,
});
