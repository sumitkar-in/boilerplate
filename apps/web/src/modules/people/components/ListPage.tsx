import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  useAsyncData,
  useServerTable,
  type AdvancedTableColumn,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import type { ListResult } from "../api/people";

type Props<T> = {
  i18n: string;
  load: (q: ServerTableQuery) => Promise<ListResult<T>>;
  columns: AdvancedTableColumn<T>[];
  rowKey: (row: T) => string;
  toolbar?: (reload: () => Promise<unknown>) => React.ReactNode;
  actions?: (row: T, reload: () => Promise<unknown>) => React.ReactNode;
  /** Bumped by the page when something outside the table changed its rows. */
  version?: number;
};

/** A server-searched, server-paged list with an optional toolbar and actions column. */
export function ListPage<T>({
  i18n,
  load,
  columns,
  rowKey,
  toolbar,
  actions,
  version,
}: Props<T>) {
  const { t } = useTranslation();
  const table = useServerTable();
  const fetchRows = useCallback(
    () => load(table.query),
    [load, table.query, version],
  );
  const { data, loading, reload } = useAsyncData(
    fetchRows,
    t("people.loadFailed"),
  );
  const all = actions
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
    <section
      className="boilerplate-view-container"
      aria-label={t(`${i18n}.title`)}
    >
      <div className="ui-page-body">
        <AdvancedDataTable<T>
          data={data?.rows ?? []}
          columns={all}
          toolbarActions={toolbar?.(reload)}
          rowKey={rowKey}
          isLoading={loading}
          emptyMessage={t(`${i18n}.empty`)}
          searchPlaceholder={t("people.search")}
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
      </div>
    </section>
  );
}
