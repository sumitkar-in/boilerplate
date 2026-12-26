import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import type { RegisterSide } from "@boilerplate/contracts";
import {
  AdvancedDataTable,
  ErrorState,
  useAsyncData,
  useServerTable,
} from "@boilerplate/ui-common";
import type { Range } from "../api";
import { listRegister, type RegisterRow } from "../api/registers";
import { ExportButtons } from "../components/ExportButtons";
import { RangeBar } from "../components/RangeBar";
import { useCanConfigure } from "../hooks";
import { PartySelect } from "../components/receivables/PartySelect";
import { registerColumns } from "../components/registers/registerColumns";
import { RegisterTotals } from "../components/registers/RegisterTotals";
import { useUrlRange } from "../components/useUrlRange";

/** What was sold or bought, one row per posted document. */
export function RegisterPage({
  side,
  notesOnly,
}: {
  side: RegisterSide;
  notesOnly?: boolean;
}) {
  const { t } = useTranslation();
  const canPost = useCanConfigure();
  const page = notesOnly
    ? side === "sales"
      ? "credit-notes"
      : "debit-notes"
    : `${side}-register`;
  const only = notesOnly ? ("true" as const) : undefined;
  const table = useServerTable();
  const fromUrl = useUrlRange();
  const [range, setRange] = useState<Range>(fromUrl);
  const [partyId, setPartyId] = useState("");
  const { search, limit, offset } = table.query;
  const load = useCallback(
    () =>
      listRegister(side, {
        ...range,
        partyId: partyId || undefined,
        search,
        notesOnly: only,
        limit,
        offset,
      }),
    [side, range, partyId, search, only, limit, offset],
  );
  const { data, loading, error, reload } = useAsyncData(
    load,
    t("accounting.loadFailed"),
  );
  const currency = data?.rows[0]?.currency;

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t(`accounting.tabs.${page}`)}
    >
      <div className="ui-page-body">
        <RangeBar
          onApply={(r) => {
            table.setPage(0);
            setRange(r);
          }}
        />
        <div className="flex flex-wrap items-end justify-between gap-2 px-4 py-2">
          <PartySelect
            className="min-w-60"
            value={partyId}
            onChange={(next) => {
              table.setPage(0);
              setPartyId(next);
            }}
          />
          <ExportButtons
            resource={`register-${side}`}
            query={{
              ...range,
              partyId: partyId || undefined,
              search,
              notesOnly: only,
            }}
          />
        </div>
        {error && <ErrorState title={error} onRetry={() => void reload()} />}
        {data && currency && (
          <RegisterTotals totals={data.totals} currency={currency} />
        )}
        <AdvancedDataTable<RegisterRow>
          data={data?.rows ?? []}
          columns={registerColumns(t, side, {
            notesOnly,
            canPost,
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
