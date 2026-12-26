import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import type { PartySide } from "@boilerplate/contracts";
import {
  AdvancedDataTable,
  ErrorState,
  useAsyncData,
  useServerTable,
} from "@boilerplate/ui-common";
import {
  listOpenBills,
  type BalanceFilters,
  type OpenBillRow,
} from "../api/partyBalances";
import { BalanceFilterBar } from "../components/balances/BalanceFilterBar";
import { billColumns } from "../components/balances/billColumns";
import { ExportButtons } from "../components/ExportButtons";

/** Open invoices or supplier bills as of a date, with the days each is overdue. */
export function OpenBillsPage({ side }: { side: PartySide }) {
  const { t } = useTranslation();
  const table = useServerTable();
  const [params] = useSearchParams();
  const [filters, setFilters] = useState<BalanceFilters>(() => ({
    partyId: params.get("partyId") ?? undefined,
    asOf: params.get("asOf") ?? undefined,
  }));
  const { search, limit, offset } = table.query;
  const load = useCallback(
    () => listOpenBills(side, { ...filters, search, limit, offset }),
    [side, filters, search, limit, offset],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t(`accounting.tabs.${side}-invoices`)}
    >
      <div className="ui-page-body">
        <BalanceFilterBar
          compare
          value={filters}
          onChange={(next) => {
            table.setPage(0);
            setFilters(next);
          }}
        />
        <div className="flex justify-end px-4 py-2">
          <ExportButtons
            resource={`${side}-bills`}
            query={{ ...filters, search }}
          />
        </div>
        {error && <ErrorState title={error} onRetry={() => void reload()} />}
        <AdvancedDataTable<OpenBillRow>
          data={data?.rows ?? []}
          columns={billColumns(t, filters.compareTo ?? "")}
          rowKey={(r) => r.billId}
          isLoading={loading}
          emptyMessage={t("accounting.ageing.empty")}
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
