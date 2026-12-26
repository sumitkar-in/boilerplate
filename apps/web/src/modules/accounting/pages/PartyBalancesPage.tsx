import { useCallback, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import type { PartySide } from "@boilerplate/contracts";
import {
  AdvancedDataTable,
  ErrorState,
  MoneyDisplay,
  useAsyncData,
  useServerTable,
} from "@boilerplate/ui-common";
import {
  BALANCE_AMOUNTS,
  listPartyBalances,
  type BalanceFilters,
  type PartyBalanceRow,
} from "../api/partyBalances";
import { BalanceFilterBar } from "../components/balances/BalanceFilterBar";
import { balanceColumns } from "../components/balances/balanceColumns";
import { ExportButtons } from "../components/ExportButtons";

/** What customers owe, or what suppliers are owed, party by party. */
export function PartyBalancesPage({ side }: { side: PartySide }) {
  const { t } = useTranslation();
  const table = useServerTable();
  const [query] = useSearchParams();
  const [filters, setFilters] = useState<BalanceFilters>(() => ({
    asOf: query.get("asOf") ?? undefined,
    branchId: query.get("branchId") ?? undefined,
  }));
  const { search, limit, offset } = table.query;
  const load = useCallback(
    () => listPartyBalances(side, { ...filters, search, limit, offset }),
    [side, filters, search, limit, offset],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  const currency = data?.currency ?? "";

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t(`accounting.tabs.${side}s`)}
    >
      <div className="ui-page-body">
        <BalanceFilterBar
          value={filters}
          onChange={(next) => {
            table.setPage(0);
            setFilters(next);
          }}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
          <dl className="flex flex-wrap gap-4 text-sm">
            {data &&
              currency &&
              BALANCE_AMOUNTS.map((key) => (
                <div key={key}>
                  <dt className="text-[var(--muted-foreground)]">
                    {t(`accounting.balances.amounts.${key}`)}
                  </dt>
                  <dd className="font-medium">
                    <MoneyDisplay
                      minorUnits={data.totals[key]}
                      currency={currency}
                    />
                  </dd>
                </div>
              ))}
          </dl>
          <ExportButtons resource={`${side}s`} query={{ ...filters, search }} />
        </div>
        {error && <ErrorState title={error} onRetry={() => void reload()} />}
        <AdvancedDataTable<PartyBalanceRow>
          data={data?.rows ?? []}
          columns={currency ? balanceColumns(t, side, currency) : []}
          rowKey={(r) => r.partyId}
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
