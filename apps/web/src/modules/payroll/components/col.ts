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

/** A column that draws something, such as a button. */
export const drawn = <T>(
  key: string,
  title: string,
  render: (r: T) => React.ReactNode,
): AdvancedTableColumn<T> => ({
  key,
  title,
  filterable: false,
  sortable: false,
  render,
});
