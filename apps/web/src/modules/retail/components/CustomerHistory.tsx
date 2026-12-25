import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  useAsyncData,
  useServerTable,
  type AdvancedTableColumn,
  type ServerTableQuery,
} from "@boilerplate/ui-common";
import type { Page } from "../api/retail";

type Props<T> = {
  title: string;
  load: (q: ServerTableQuery) => Promise<Page<T>>;
  columns: AdvancedTableColumn<T>[];
  rowKey: (row: T) => string;
};

/** A server-paged list with no search box. */
export function CustomerHistory<T>({ title, load, columns, rowKey }: Props<T>) {
  const { t } = useTranslation();
  const table = useServerTable();
  const fetchRows = useCallback(() => load(table.query), [load, table.query]);
  const { data, loading } = useAsyncData(fetchRows, t("retail.failed"));
  const shown = useMemo(() => data?.rows ?? [], [data]);
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold">{title}</h3>
      <AdvancedDataTable<T>
        data={shown}
        columns={columns}
        rowKey={rowKey}
        isLoading={loading}
        emptyMessage={t("retail.customers.noHistory")}
        pagination={{
          page: table.page,
          pageSize: table.pageSize,
          total: data?.total ?? 0,
          onPageChange: table.setPage,
          onPageSizeChange: table.setPageSize,
        }}
      />
    </section>
  );
}
