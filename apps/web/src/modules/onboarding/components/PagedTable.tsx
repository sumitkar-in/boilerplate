import { useCallback, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  useAsyncData,
  useServerTable,
  type AdvancedTableColumn,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import type { Page } from "../api/onboarding";

export type Column<T> = {
  key: string;
  title: string;
  value?: (row: T) => string;
  render?: (row: T) => ReactNode;
};

type Props<T> = {
  /** Must be stable between renders. */
  load: (query: ServerTableQuery) => Promise<Page<T>>;
  columns: (reload: () => Promise<void>) => Column<T>[];
  toolbar?: (reload: () => Promise<void>) => ReactNode;
};

/** A server-paged table. */
export function PagedTable<T extends { id: string }>({
  load,
  columns,
  toolbar,
}: Props<T>) {
  const { t } = useTranslation();
  const table = useServerTable();
  const fetch = useCallback(() => load(table.query), [load, table.query]);
  const { data, loading, reload } = useAsyncData(
    fetch,
    t("onboarding.loadFailed"),
  );
  const shown: AdvancedTableColumn<T>[] = columns(reload).map((c) => ({
    key: c.key,
    title: c.title,
    getValue: c.value ?? (() => ""),
    render: c.render,
    filterable: false,
    sortable: false,
  }));

  return (
    <AdvancedDataTable<T>
      data={data?.rows ?? []}
      columns={shown}
      rowKey={(r) => r.id}
      isLoading={loading}
      emptyMessage={t("onboarding.empty")}
      toolbarActions={toolbar?.(reload)}
      pagination={{
        page: table.page,
        pageSize: table.pageSize,
        total: data?.total ?? 0,
        onPageChange: table.setPage,
        onPageSizeChange: table.setPageSize,
      }}
    />
  );
}
