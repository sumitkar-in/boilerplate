import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  useAsyncData,
  useServerTable,
  type AdvancedTableColumn,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import type { ListResult } from "../api/masters";

type Props<T> = {
  i18n: string;
  load: (q: ServerTableQuery) => Promise<ListResult<T>>;
  columns: AdvancedTableColumn<T>[];
  rowKey: (row: T) => string;
  /** The stock-on-hand report has no search; everything else does. */
  searchable?: boolean;
  /** Buttons above the table; `reload` refreshes the list after a write. */
  toolbar?: (reload: () => Promise<unknown>) => React.ReactNode;
  /** Shown under the table. */
  footer?: React.ReactNode;
  /** An actions column; return null for rows with nothing to do. */
  actions?: (row: T, reload: () => Promise<unknown>) => React.ReactNode;
};

/** A server-paged, read-only list of one stock record kind. */
export function StockListPage<T>({
  i18n,
  load,
  columns,
  rowKey,
  searchable = true,
  toolbar,
  actions,
  footer,
}: Props<T>) {
  const { t } = useTranslation();
  const table = useServerTable();
  const fetchRows = useCallback(() => load(table.query), [load, table.query]);
  const { data, loading, reload } = useAsyncData(
    fetchRows,
    t("inventory.loadFailed"),
  );
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t(`${i18n}.title`)}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<T>
          data={data?.rows ?? []}
          columns={
            actions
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
              : columns
          }
          toolbarActions={toolbar?.(reload)}
          rowKey={rowKey}
          isLoading={loading}
          emptyMessage={t(`${i18n}.empty`)}
          searchPlaceholder={t("inventory.search")}
          searchValue={searchable ? table.search : undefined}
          onSearchChange={searchable ? table.setSearch : undefined}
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
