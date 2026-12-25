import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { Eye } from "lucide-react";
import { VOUCHER_DRAFT_STATUSES } from "@boilerplate/contracts";
import {
  AdvancedDataTable,
  Button,
  encodeListFilters,
  ErrorState,
  MoneyDisplay,
  Select,
  StatusPill,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { listDrafts, type VoucherDraft } from "../api/drafts";
import { DraftDetail } from "../components/drafts/DraftDetail";
import { DRAFT_TONE } from "../components/drafts/draftStatus";
import { usePagedList } from "../components/receivables/usePagedList";

/** Vouchers not posted yet, and those that went through approval. Nothing here is in the books. */
export function VoucherDraftsPage() {
  const { t } = useTranslation();
  const [query, setQuery] = useSearchParams();
  const [status, setStatus] = useState("");
  const filters = useMemo(
    () => ({
      filters: encodeListFilters(
        status ? [{ field: "status", operator: "equals", value: status }] : [],
      ),
    }),
    [status],
  );
  const { table, data, loading, error, reload } = usePagedList(
    listDrafts,
    filters,
    t("accounting.loadFailed"),
  );
  const open = query.get("id");
  const plain = { sortable: false, filterable: false } as const;
  const columns: AdvancedTableColumn<VoucherDraft>[] = [
    { key: "voucherDate", title: t("accounting.reports.date"), ...plain, getValue: (r) => r.voucherDate },
    { key: "kind", title: t("accounting.reports.type"), ...plain, getValue: (r) => t(`accounting.voucherTypes.kinds.${r.kind}`) },
    { key: "narration", title: t("accounting.reports.narration"), ...plain, getValue: (r) => r.payload.narration ?? "" },
    {
      key: "total", title: t("accounting.reports.amount"), ...plain, align: "right",
      getValue: (r) => r.totalMinor,
      render: (r) => <MoneyDisplay minorUnits={r.totalMinor} currency={r.currency} />,
    },
    {
      key: "status", title: t("accounting.drafts.status"), ...plain,
      getValue: (r) => r.status,
      render: (r) => <StatusPill label={t(`accounting.drafts.statuses.${r.status}`)} tone={DRAFT_TONE[r.status]} />,
    },
    {
      key: "open", title: "", ...plain, getValue: () => "",
      render: (r) => (
        <Button size="sm" variant="ghost" aria-label={t("accounting.drafts.open")} onClick={() => setQuery({ id: r.id })}>
          <Eye size={14} aria-hidden="true" />
        </Button>
      ),
    },
  ];
  return (
    <section className="boilerplate-view-container" aria-label={t("accounting.drafts.title")}>
      <div className="ui-page-body">
        {error && <ErrorState title={error} onRetry={() => void reload()} />}
        <div className="flex justify-end px-4 py-2">
          <Select
              aria-label={t("accounting.drafts.status")}
              value={status}
              options={[
                { value: "", label: t("accounting.drafts.allStatuses") },
                ...VOUCHER_DRAFT_STATUSES.map((s) => ({ value: s, label: t(`accounting.drafts.statuses.${s}`) })),
              ]}
              onChange={(e) => {
                table.setPage(0);
                setStatus(e.target.value);
              }}
            />
        </div>
        <AdvancedDataTable<VoucherDraft>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("accounting.drafts.empty")}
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
      {open && (
        <DraftDetail key={open} id={open} onClose={() => setQuery({})} onChanged={() => void reload()} />
      )}
    </section>
  );
}
