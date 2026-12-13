import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, Modal, useToast } from "@boilerplate/ui-common";
import { useIdempotentKey } from "../../../core/hooks/useIdempotentKey";
import { returnBill, type Bill } from "../api/retail";

const today = () => new Date().toISOString().slice(0, 10);

/** Takes the whole bill back: the sale is reversed and the goods go back into stock. */
export function ReturnBillModal({
  bill,
  onClose,
  onDone,
}: {
  bill: Bill;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const keyFor = useIdempotentKey("return");
  const [date, setDate] = useState(today());
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    try {
      const body = { returnDate: date, reason: reason.trim() };
      await returnBill(bill.id, { ...body, idempotencyKey: keyFor(body) });
      showToast(t("retail.bills.returned", { number: bill.number }), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("retail.failed"), "error");
    } finally {
      setSaving(false);
    }
  }
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("retail.bills.returnTitle", { number: bill.number })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("retail.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={saving || reason.trim().length < 3}
            onClick={() => void submit()}
          >
            {t("retail.bills.return")}
          </Button>
        </>
      }
    >
      <p className="mb-3 opacity-80">{t("retail.bills.returnHelp")}</p>
      <Input
        label={t("retail.bills.returnDate")}
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
      />
      <Input
        label={t("retail.bills.reason")}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
      />
    </Modal>
  );
}
