import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Modal,
  MoneyInput,
  Select,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { getCashLedgers } from "../../api/approvals";
import { settleBill, type Bill } from "../../api/receivables";

type Props = { bill: Bill; onClose: () => void; onDone: () => void };

/** Takes a receipt, or records a payment, against one bill: posted and allocated together. */
export function SettleDialog({ bill, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const key = useRef(`settle-${crypto.randomUUID()}`);
  const { data } = useAsyncData(getCashLedgers, t("accounting.loadFailed"));
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [ledger, setLedger] = useState("");
  const [amount, setAmount] = useState(bill.outstandingMinor);
  const [reference, setReference] = useState("");
  const [saving, setSaving] = useState(false);
  const title = t(`accounting.bills.settle.${bill.direction}`, {
    number: bill.billNo,
  });

  async function submit() {
    if (!ledger || BigInt(amount || "0") <= 0n) {
      showToast(t("accounting.bills.settle.incomplete"), "error");
      return;
    }
    setSaving(true);
    try {
      const made = await settleBill(bill.id, {
        date,
        amountMinor: amount,
        moneyLedgerId: ledger,
        reference: reference || undefined,
        idempotencyKey: key.current,
      });
      showToast(
        t("accounting.bills.settle.done", { number: made.number }),
        "success",
      );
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

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={title}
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
            {title}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Input
          type="date"
          label={t("accounting.reports.date")}
          value={date}
          min={bill.billDate}
          onChange={(e) => setDate(e.target.value)}
        />
        <Select
          label={t("accounting.bills.settle.through")}
          value={ledger}
          options={[
            { value: "", label: t("accounting.bills.settle.choose") },
            ...(data ?? []).map((l) => ({ value: l.id, label: l.name })),
          ]}
          onChange={(e) => setLedger(e.target.value)}
        />
        <MoneyInput
          label={t("accounting.bills.amount")}
          currency={bill.currency}
          value={amount}
          onChange={setAmount}
        />
        <Input
          label={t("accounting.entry.reference")}
          value={reference}
          maxLength={64}
          onChange={(e) => setReference(e.target.value)}
        />
      </div>
    </Modal>
  );
}
