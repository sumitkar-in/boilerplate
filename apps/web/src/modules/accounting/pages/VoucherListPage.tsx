import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { VOUCHER_LIST_STATUSES } from "@boilerplate/contracts";
import {
  AdvancedDataTable,
  ErrorState,
  Select,
  useAsyncData,
  useServerTable,
} from "@boilerplate/ui-common";
import type { Range } from "../api";
import { listAllVouchers, type VoucherListRow } from "../api/voucherList";
import { ExportButtons } from "../components/ExportButtons";
import { RangeBar } from "../components/RangeBar";
import { voucherListColumns } from "../components/voucher/voucherListColumns";
import { useCanConfigure } from "../hooks";

/** Every voucher and every draft, in one place. */
export function VoucherListPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canReverse = useCanConfigure();
  const table = useServerTable();
  const [status, setStatus] = useState("");
  const [range, setRange] = useState<Range>({});
  const { search } = table.query;
  const { limit, offset } = table.query;
  const load = useCallback(
    () =>
      listAllVouchers({
        ...range,
        search,
        status: status || undefined,
        limit,
        offset,
      }),
    [range, search, status, limit, offset],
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
          <Select
            label={t("accounting.drafts.status")}
            value={status}
            options={[
              { value: "", label: t("accounting.voucherList.anyStatus") },
              ...VOUCHER_LIST_STATUSES.map((s) => ({
                value: s,
                label: t(`accounting.voucherList.statuses.${s}`),
              })),
            ]}
            onChange={(e) => {
              table.setPage(0);
              setStatus(e.target.value);
            }}
          />
          <ExportButtons
            resource="voucher-list"
            query={{ ...range, search, status: status || undefined }}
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
