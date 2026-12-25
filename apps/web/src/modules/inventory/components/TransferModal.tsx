import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  DateInput,
  Input,
  Modal,
  SearchableSelect,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { warehouses } from "../api/masters";
import { chosenTotal } from "../../../core/lots";
import { TransferRows, type TransferRow } from "./TransferRows";
import { createTransfer } from "../api/stock";

const today = () => new Date().toISOString().slice(0, 10);

/** Sends stock from one warehouse to another. It leaves the source at once and waits in transit for the GRN. */
export function TransferModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("inventory.loadFailed");
  const { data: houses } = useAsyncData(warehouses.all, failed);
  const attempt = useRef<{ body: string; key: string } | null>(null);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [date, setDate] = useState(today());
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<TransferRow[]>([
    { itemId: "", quantity: "" },
  ]);
  const [saving, setSaving] = useState(false);
  const pick = [
    { value: "", label: t("inventory.none") },
    ...(houses ?? [])
      .filter((w) => !w.isTransit)
      .map((w) => ({ value: w.id, label: w.name })),
  ];

  async function submit() {
    setSaving(true);
    try {
      const fields = {
        fromWarehouseId: from,
        toWarehouseId: to,
        dispatchDate: date,
        narration: note.trim() || undefined,
        lines: rows.map((r) => {
          const lots = Object.entries(r.lots ?? {}).map(
            ([lotId, quantity]) => ({ lotId, quantity: quantity.trim() }),
          );
          return lots.length > 0
            ? { itemId: r.itemId, quantity: chosenTotal(r.lots!), lots }
            : { itemId: r.itemId, quantity: r.quantity.trim() };
        }),
      };
      const body = JSON.stringify(fields);
      if (attempt.current?.body !== body)
        attempt.current = { body, key: `trf-${crypto.randomUUID()}` };
      await createTransfer({ ...fields, idempotencyKey: attempt.current.key });
      showToast(t("inventory.transfers.sent"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("inventory.transfers.new")}
      maxWidth="680px"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("inventory.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={saving}
            onClick={() => void submit()}
          >
            {t("inventory.transfers.send")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 [&_.ui-field]:mb-0">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <SearchableSelect
            label={t("inventory.transfers.from")}
            value={from}
            options={pick}
            onValueChange={(id) => {
              setFrom(id);
              // Units belong to the warehouse they were picked from.
              setRows((all) => all.map((r) => ({ ...r, lots: {} })));
            }}
          />
          <SearchableSelect
            label={t("inventory.transfers.to")}
            value={to}
            options={pick}
            onValueChange={setTo}
          />
          <DateInput
            label={t("inventory.documents.date")}
            value={date}
            onChange={setDate}
          />
          <Input
            label={t("inventory.counts.narration")}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
        <TransferRows rows={rows} from={from} onChange={setRows} />
      </div>
    </Modal>
  );
}
