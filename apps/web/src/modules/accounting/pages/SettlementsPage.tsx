import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  ConfirmDialog,
  Select,
  useAccess,
} from "@boilerplate/ui-common";
import {
  listSettlements,
  type Direction,
  type Settlement,
  type SettlementShow,
} from "../api/receivables";
import { BranchFilterSelect } from "../components/branches/BranchFilterSelect";
import { PartySelect } from "../components/receivables/PartySelect";
import {
  settlementColumns,
  settlementKey,
} from "../components/receivables/settlementColumns";
import { useAutoAllocate } from "../components/receivables/useAutoAllocate";
import { usePagedList } from "../components/receivables/usePagedList";

/** Receipts and payments with what is still unapplied; admins can auto-allocate one to the oldest open bills. */
export function SettlementsPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const [direction, setDirection] = useState<Direction | "">("");
  const [partyId, setPartyId] = useState("");
  const [show, setShow] = useState<SettlementShow>("unapplied");
  const [branchId, setBranchId] = useState("");
  const [pending, setPending] = useState<Settlement | null>(null);
  const filters = useMemo(
    () => ({
      direction: direction || undefined,
      partyId: partyId || undefined,
      branchId: branchId || undefined,
      show,
    }),
    [direction, partyId, branchId, show],
  );
  const { table, data, loading, reload } = usePagedList(
    listSettlements,
    filters,
    t("accounting.loadFailed"),
  );

  const autoRun = useAutoAllocate(reload);
  const columns = settlementColumns(t, canConfigure ? setPending : undefined);

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.tabs.settlements")}
    >
      <div className="flex flex-wrap items-end gap-4 px-4 pt-3">
        <Select
          label={t("accounting.settlements.show")}
          value={show}
          options={(["unapplied", "applied", "all"] as const).map((v) => ({
            value: v,
            label: t(`accounting.settlements.shows.${v}`),
          }))}
          onChange={(e) => {
            table.setPage(0);
            setShow(e.target.value as SettlementShow);
          }}
        />
        <Select
          label={t("accounting.bills.direction")}
          value={direction}
          options={[
            { value: "", label: t("accounting.bills.both") },
            { value: "receivable", label: t("accounting.bills.receivable") },
            { value: "payable", label: t("accounting.bills.payable") },
          ]}
          onChange={(e) => {
            table.setPage(0);
            setDirection(e.target.value as Direction | "");
          }}
        />
        <BranchFilterSelect
          value={branchId}
          onChange={(v) => {
            table.setPage(0);
            setBranchId(v);
          }}
        />
        <PartySelect
          value={partyId}
          onChange={(v) => {
            table.setPage(0);
            setPartyId(v);
          }}
        />
      </div>
      <div className="ui-page-body">
        <AdvancedDataTable<Settlement>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={settlementKey}
          isLoading={loading}
          emptyMessage={t("accounting.settlements.empty")}
          enableToolbar={false}
          pagination={{
            page: table.page,
            pageSize: table.pageSize,
            total: data?.total ?? 0,
            onPageChange: table.setPage,
            onPageSizeChange: table.setPageSize,
          }}
        />
      </div>
      <ConfirmDialog
        isOpen={pending !== null}
        title={t("accounting.settlements.autoTitle")}
        message={t("accounting.settlements.autoMessage", {
          number: pending?.number ?? "",
        })}
        onCancel={() => setPending(null)}
        onConfirm={() => {
          const s = pending;
          setPending(null);
          if (s) void autoRun(s);
        }}
      />
    </section>
  );
}
