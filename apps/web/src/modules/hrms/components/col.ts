/** A read-only text column for a small table. */
export const col = <T>(key: string, title: string, v: (r: T) => string) => ({
  key,
  title,
  filterable: false,
  sortable: false,
  getValue: v,
});
