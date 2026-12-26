import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  AdvancedDataTable,
  Button,
  Input,
  Modal,
  MoneyDisplay,
  Select,
  useAsyncData,
  useToast,
  type AdvancedTableColumn,
} from "@boilerplate/ui-common";
import { getCashLedgers } from "../../api/approvals";
import { createBatch } from "../../api/paymentBatches";
import { listBills, type Bill } from "../../api/receivables";
import { usePagedList } from "../receivables/usePagedList";

type Props = { onClose: () => void; onDone: () => void };

const FILTERS = { direction: "payable", status: "open" } as const;

/** Picks the suppliers' bills to pay together; each is paid for what it still owes. */
export function NewBatchDialog({ onClose, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { data: cash } = useAsyncData(
    getCashLedgers,
    t("accounting.loadFailed"),
  );
  const { table, data, loading } = usePagedList(
    listBills,
    FILTERS,
    t("accounting.loadFailed"),
  );
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [ledger, setLedger] = useState("");
  // Kept by id with its amount, so ticks survive a change of page.
  const [picked, setPicked] = useState<Map<string, string>>(new Map());
  const [saving, setSaving] = useState(false);
  const selected = useMemo(() => [...picked.keys()], [picked]);

  const select = (ids: string[]) =>
    setPicked(
      new Map(
        ids.map((id) => [
          id,
          data?.rows.find((b) => b.id === id)?.outstandingMinor ??
            picked.get(id)!,
        ]),
      ),
    );

  async function submit() {
    if (!ledger || !picked.size) {
      showToast(t("accounting.batches.incomplete"), "error");
      return;
    }
    setSaving(true);
    try {
      await createBatch({
        plannedDate: date,
        moneyLedgerId: ledger,
        lines: [...picked].map(([billId, amountMinor]) => ({
          billId,
          amountMinor,
        })),
      });
      showToast(t("accounting.batches.raised"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.documents.failed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  const plain = { sortable: false, filterable: false } as const;
  const columns: AdvancedTableColumn<Bill>[] = [
    {
      key: "party",
      title: t("accounting.batches.supplier"),
      ...plain,
      getValue: (r) => r.partyName,
    },
    {
      key: "billNo",
      title: t("accounting.batches.bill"),
      ...plain,
      getValue: (r) => r.billNo,
    },
    {
      key: "due",
      title: t("accounting.batches.due"),
      ...plain,
      getValue: (r) => r.dueDate,
    },
    {
      key: "owed",
      title: t("accounting.reports.amount"),
      ...plain,
      align: "right",
      getValue: (r) => r.outstandingMinor,
      render: (r) => (
        <MoneyDisplay minorUnits={r.outstandingMinor} currency={r.currency} />
      ),
    },
  ];
  return (
    <Modal
      isOpen
      onClose={onClose}
      maxWidth="720px"
      title={t("accounting.batches.new")}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("accounting.receivables.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={saving}
            onClick={() => void submit()}
          >
            {t("accounting.drafts.submit")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Input
          type="date"
          label={t("accounting.batches.planned")}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <Select
          label={t("accounting.bills.settle.through")}
          value={ledger}
          options={[
            { value: "", label: t("accounting.bills.settle.choose") },
            ...(cash ?? []).map((l) => ({ value: l.id, label: l.name })),
          ]}
          onChange={(e) => setLedger(e.target.value)}
        />
        <AdvancedDataTable<Bill>
          data={data?.rows ?? []}
          columns={columns}
          rowKey={(r) => r.id}
          isLoading={loading}
          emptyMessage={t("accounting.batches.noBills")}
          enableToolbar={false}
          selection={{
            selected,
            onChange: select,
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
    </Modal>
  );
}
