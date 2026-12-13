import { useCallback, type ReactNode } from "react";
import {
  AdvancedDataTable,
  useAsyncData,
  useServerTable,
  type AdvancedTableColumn,
  type ServerTableQuery,
} from "@boilerplate/ui-common";

export type ServerPage<T> = { rows: T[]; total: number };

type Props<T> = {
  /** Heading for screen readers. */
  title: string;
  emptyMessage: string;
  searchPlaceholder: string;
  loadFailed: string;
  load: (q: ServerTableQuery) => Promise<ServerPage<T>>;
  columns: AdvancedTableColumn<T>[];
  rowKey: (row: T) => string;
  /** Buttons above the table; `reload` refreshes the list after a write. */
  toolbar?: (reload: () => Promise<unknown>) => ReactNode;
  /** An actions column; return null for rows with nothing to do. */
  actions?: (row: T, reload: () => Promise<unknown>) => ReactNode;
  footer?: ReactNode;
};

/** A server-paged, searchable list: every list screen of a module is this component with its own columns. */
export function ServerListPage<T>({
  title,
  emptyMessage,
  searchPlaceholder,
  loadFailed,
  load,
  columns,
  rowKey,
  toolbar,
  actions,
  footer,
}: Props<T>) {
  const table = useServerTable();
  const fetchRows = useCallback(() => load(table.query), [load, table.query]);
  const { data, loading, reload } = useAsyncData(fetchRows, loadFailed);
  const withActions: AdvancedTableColumn<T>[] = actions
    ? [
        ...columns,
        {
          key: "actions",
          title: "",
          filterable: false,
          sortable: false,
          getValue: () => "",
          render: (r: T) => actions(r, reload),
        },
      ]
    : columns;
  return (
    <section className="boilerplate-view-container" aria-label={title}>
      <div className="ui-page-body">
        <AdvancedDataTable<T>
          data={data?.rows ?? []}
          columns={withActions}
          toolbarActions={toolbar?.(reload)}
          rowKey={rowKey}
          isLoading={loading}
          emptyMessage={emptyMessage}
          searchPlaceholder={searchPlaceholder}
          searchValue={table.search}
          onSearchChange={table.setSearch}
          pagination={{
            page: table.page,
            pageSize: table.pageSize,
            total: data?.total ?? 0,
            onPageChange: table.setPage,
            onPageSizeChange: table.setPageSize,
          }}
        />
        {footer}
      </div>
    </section>
  );
}
