import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  ErrorState,
  useAsyncData,
  useServerTable,
} from "@boilerplate/ui-common";
import type { Range } from "../api";
import { listAllVouchers, type VoucherListRow } from "../api/voucherList";
import { ExportButtons } from "../components/ExportButtons";
import { RangeBar } from "../components/RangeBar";
import { VoucherListFilters } from "../components/voucher/VoucherListFilters";
import { voucherListColumns } from "../components/voucher/voucherListColumns";
import { useCanConfigure } from "../hooks";
import { useUrlRange } from "../components/useUrlRange";

/** Every voucher and every draft, in one place. */
export function VoucherListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canReverse = useCanConfigure();
  const table = useServerTable();
  const [status, setStatus] = useState("");
  const [kind, setKind] = useState("");
  const fromUrl = useUrlRange();
  const [range, setRange] = useState<Range>(fromUrl);
  const { search } = table.query;
  const { limit, offset } = table.query;
  const load = useCallback(
    () =>
      listAllVouchers({
        ...range,
        search,
        status: status || undefined,
        kind: kind || undefined,
        limit,
        offset,
      }),
    [range, search, status, kind, limit, offset],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.tabs.voucher-list")}
    >
      <div className="ui-page-body">
        <RangeBar
          onApply={(r) => {
            table.setPage(0);
            setRange(r);
          }}
        />
        <div className="flex flex-wrap items-end justify-between gap-2 px-4 py-2">
          <VoucherListFilters
            status={status}
            kind={kind}
            onChange={(next) => {
              table.setPage(0);
              setStatus(next.status);
              setKind(next.kind);
            }}
          />
          <ExportButtons
            resource="voucher-list"
            query={{
              ...range,
              search,
              status: status || undefined,
              kind: kind || undefined,
            }}
          />
        </div>
        {error && <ErrorState title={error} onRetry={() => void reload()} />}
        <AdvancedDataTable<VoucherListRow>
          data={data?.rows ?? []}
          columns={voucherListColumns(t, {
            canReverse,
            openDraft: (id) => navigate(`../drafts?id=${id}`),
            onChanged: () => void reload(),
          })}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("accounting.reports.empty")}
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
