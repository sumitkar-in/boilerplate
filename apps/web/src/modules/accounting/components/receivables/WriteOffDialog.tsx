import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Modal,
  MoneyInput,
  useToast,
} from "@boilerplate/ui-common";
import { writeOffBill, type Bill } from "../../api/receivables";

type Props = { bill: Bill; onClose: () => void; onDone: () => void };

/** Asks to write off what a customer will not pay; a second person has to agree. */
export function WriteOffDialog({ bill, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState(bill.outstandingMinor);
  const [narration, setNarration] = useState("");
  const [saving, setSaving] = useState(false);
  const key = useRef(`write-off-${crypto.randomUUID()}`);
  const title = t("accounting.bills.writeOff.title", { number: bill.billNo });

  async function submit() {
    setSaving(true);
    try {
      await writeOffBill(bill.id, {
        date,
        amountMinor: amount,
        narration: narration || undefined,
        idempotencyKey: key.current,
      });
      showToast(t("accounting.drafts.done.submit"), "success");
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
            {t("accounting.drafts.submit")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm">{t("accounting.bills.writeOff.help")}</p>
        <Input
          type="date"
          label={t("accounting.reports.date")}
          value={date}
          min={bill.billDate}
          onChange={(e) => setDate(e.target.value)}
        />
        <MoneyInput
          label={t("accounting.bills.amount")}
          currency={bill.currency}
          value={amount}
          onChange={setAmount}
        />
        <Input
          label={t("accounting.reports.narration")}
          value={narration}
          maxLength={1000}
          onChange={(e) => setNarration(e.target.value)}
        />
      </div>
    </Modal>
  );
}
