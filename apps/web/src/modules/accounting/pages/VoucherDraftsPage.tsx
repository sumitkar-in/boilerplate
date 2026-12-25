import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import { Eye } from "lucide-react";
import { VOUCHER_DRAFT_STATUSES } from "@boilerplate/contracts";
import {
  AdvancedDataTable,
  useAccess,
  Button,
  encodeListFilters,
  ErrorState,
  MoneyDisplay,
  Select,
  StatusPill,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { SavedViews } from "../../../core/components/SavedViews";
import { listDrafts, type VoucherDraft } from "../api/drafts";
import { DraftImportButton } from "../components/drafts/DraftImportButton";
import { DraftBulkBar } from "../components/drafts/DraftBulkBar";
import { DraftDetail } from "../components/drafts/DraftDetail";
import { DRAFT_TONE } from "../components/drafts/draftStatus";
import { usePagedList } from "../components/receivables/usePagedList";
import { ExportButtons } from "../components/ExportButtons";

/** Vouchers not posted yet, and those that went through approval. Nothing here is in the books. */
export function VoucherDraftsPage() {
  const { t } = useTranslation();
  const [query, setQuery] = useSearchParams();
  const { canWrite } = useAccess();
  const [status, setStatus] = useState("");
  const [ticked, setTicked] = useState<string[]>([]);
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
  // Only rows on screen count as ticked, so a change of page or filter drops the rest.
  const selected = ticked.filter((id) => data?.rows.some((r) => r.id === id));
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
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2">
          <SavedViews
            viewKey="accounting.drafts"
            current={{ status, pageSize: table.pageSize }}
            onApply={(view) => {
              const v = view as { status?: string; pageSize?: number };
              setStatus(v.status ?? "");
              table.applyView({ pageSize: v.pageSize });
            }}
          />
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
        <div className="flex flex-wrap items-center justify-end gap-2 px-4 pb-2">
          {canWrite && <DraftImportButton onImported={() => void reload()} />}
          <ExportButtons
            resource="voucher-drafts"
            query={{ filters: filters.filters }}
          />
        </div>
        <DraftBulkBar
          selected={selected}
          onClear={() => setTicked([])}
          onDone={() => void reload()}
        />
        <AdvancedDataTable<VoucherDraft>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("accounting.drafts.empty")}
          enableToolbar={false}
          selection={{
            selected,
            onChange: setTicked,
            isSelectable: (r) =>
              r.status !== "posted" && r.status !== "cancelled",
            selectAllLabel: t("common.selectAll"),
            selectRowLabel: t("common.selectRow"),
          }}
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
