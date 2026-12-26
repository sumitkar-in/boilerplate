import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  MoneyDisplay,
  StatusPill,
  useAccess,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { listBills, type Bill, type BillFilters } from "../api/receivables";
import { BillActions } from "../components/receivables/BillActions";
import { BillDialogs } from "../components/receivables/BillDialogs";
import { BillFiltersBar } from "../components/receivables/BillFilters";
import { ExportButtons } from "../components/ExportButtons";
import { usePagedList } from "../components/receivables/usePagedList";

const plain = { filterable: false, sortable: false } as const;
const TONE = { open: "info", settled: "success", reversed: "neutral" } as const;

/** Bills created by invoices, with what is still outstanding. The server filters and pages; no client filtering. */
export function BillsPage() {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const [filters, setFilters] = useState<BillFilters>({ status: "open" });
  const [allocating, setAllocating] = useState<Bill | null>(null);
  const [writingOff, setWritingOff] = useState<Bill | null>(null);
  const [settling, setSettling] = useState<Bill | null>(null);
  const [viewing, setViewing] = useState<Bill | null>(null);
  const list = usePagedList(listBills, filters, t("accounting.loadFailed"));
  const { table, data, loading, reload } = list;

  const money = (
    key: keyof Pick<
      Bill,
      "amountMinor" | "allocatedMinor" | "outstandingMinor"
    >,
    title: string,
  ) => ({
    key,
    title,
    ...plain,
    align: "right" as const,
    getValue: (r: Bill) => r[key],
    render: (r: Bill) => (
      <MoneyDisplay minorUnits={r[key]} currency={r.currency} />
    ),
  });
  const columns: AdvancedTableColumn<Bill>[] = [
    {
      key: "billNo",
      title: t("accounting.bills.billNo"),
      ...plain,
      getValue: (r) => r.billNo,
    },
    {
      key: "party",
      title: t("accounting.receivables.party"),
      ...plain,
      getValue: (r) => `${r.partyCode} ${r.partyName}`,
    },
    {
      key: "direction",
      title: t("accounting.bills.direction"),
      ...plain,
      getValue: (r) => r.direction,
      render: (r) => t(`accounting.bills.${r.direction}`),
    },
    {
      key: "billDate",
      title: t("accounting.bills.billDate"),
      ...plain,
      getValue: (r) => r.billDate,
    },
    {
      key: "dueDate",
      title: t("accounting.bills.dueDate"),
      ...plain,
      getValue: (r) => r.dueDate,
    },
    money("amountMinor", t("accounting.bills.amount")),
    money("outstandingMinor", t("accounting.bills.outstanding")),
    {
      key: "status",
      title: t("accounting.bills.status"),
      ...plain,
      getValue: (r) => r.status,
      render: (r) => (
        <StatusPill tone={TONE[r.status]}>
          {t(`accounting.bills.statuses.${r.status}`)}
        </StatusPill>
      ),
    },
    {
      key: "actions",
      title: "",
      width: "160px",
      align: "right",
      isAction: true,
      render: (r) => (
        <BillActions
          bill={r}
          canAllocate={canConfigure}
          onSettle={setSettling}
          onWriteOff={setWritingOff}
          onView={setViewing}
          onAllocate={setAllocating}
        />
      ),
    },
  ];

  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.tabs.bills")}
    >
      <BillFiltersBar
        value={filters}
        onChange={(next) => {
          table.setPage(0);
          setFilters(next);
        }}
      />
      <div className="px-4 py-2">
        <ExportButtons resource="bills" query={filters} />
      </div>
      <div className="ui-page-body">
        <AdvancedDataTable<Bill>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("accounting.bills.empty")}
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
      <BillDialogs
        settling={settling}
        writingOff={writingOff}
        onCloseWriteOff={() => setWritingOff(null)}
        onCloseSettle={() => setSettling(null)}
        viewing={viewing}
        allocating={allocating}
        canUndo={canConfigure}
        onChanged={() => void reload()}
        onCloseView={() => setViewing(null)}
        onCloseAllocate={() => setAllocating(null)}
      />
    </section>
  );
}
