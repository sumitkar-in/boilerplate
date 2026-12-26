import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Eye } from "lucide-react";
import {
  AdvancedDataTable,
  Button,
  ErrorState,
  MoneyDisplay,
  StatusPill,
  useAccess,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { listBatches, type PaymentBatch } from "../api/paymentBatches";
import { BatchDetailDialog } from "../components/batches/BatchDetailDialog";
import { BATCH_TONE } from "../components/batches/batchTone";
import { NewBatchDialog } from "../components/batches/NewBatchDialog";
import { usePagedList } from "../components/receivables/usePagedList";

const NO_FILTERS = {};

/** Supplier payments approved together and sent to the bank as one file. */
export function PaymentBatchesPage() {
  const { t } = useTranslation();
  const { canWrite } = useAccess();
  const [open, setOpen] = useState<string>();
  const [raising, setRaising] = useState(false);
  const { table, data, loading, error, reload } = usePagedList(
    listBatches,
    NO_FILTERS,
    t("accounting.loadFailed"),
  );
  const plain = { sortable: false, filterable: false } as const;
  const columns: AdvancedTableColumn<PaymentBatch>[] = [
    {
      key: "plannedDate",
      title: t("accounting.batches.planned"),
      ...plain,
      getValue: (r) => r.plannedDate,
    },
    {
      key: "total",
      title: t("accounting.reports.amount"),
      ...plain,
      align: "right",
      getValue: (r) => r.totalMinor,
      render: (r) => (
        <MoneyDisplay minorUnits={r.totalMinor} currency={r.currency} />
      ),
    },
    {
      key: "status",
      title: t("accounting.drafts.status"),
      ...plain,
      getValue: (r) => r.status,
      render: (r) => (
        <StatusPill
          label={t(`accounting.batches.statuses.${r.status}`)}
          tone={BATCH_TONE[r.status]}
        />
      ),
    },
    {
      key: "open",
      title: "",
      ...plain,
      getValue: () => "",
      render: (r) => (
        <Button
          size="sm"
          variant="ghost"
          aria-label={t("accounting.batches.detail")}
          onClick={() => setOpen(r.id)}
        >
          <Eye size={14} aria-hidden="true" />
        </Button>
      ),
    },
  ];
  return (
    <section
      className="boilerplate-view-container"
      aria-label={t("accounting.batches.title")}
    >
      <div className="ui-page-body">
        {error && <ErrorState title={error} onRetry={() => void reload()} />}
        {canWrite && (
          <div className="flex justify-end px-4 py-2">
            <Button variant="primary" onClick={() => setRaising(true)}>
              {t("accounting.batches.new")}
            </Button>
          </div>
        )}
        <AdvancedDataTable<PaymentBatch>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("accounting.batches.empty")}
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
      {raising && (
        <NewBatchDialog
          onClose={() => setRaising(false)}
          onDone={() => void reload()}
        />
      )}
      {open && (
        <BatchDetailDialog
          key={open}
          id={open}
          onClose={() => setOpen(undefined)}
          onChanged={() => void reload()}
        />
      )}
    </section>
  );
}
