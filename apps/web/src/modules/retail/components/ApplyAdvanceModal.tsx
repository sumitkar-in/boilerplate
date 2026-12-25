import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Modal,
  MoneyInput,
  Select,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { useIdempotentKey } from "../../../core/hooks/useIdempotentKey";
import { applyAdvance, openBills, type Advance } from "../api/billing";

type Props = { advance: Advance; onClose: () => void; onDone: () => void };

/** Matches part of an advance to one of the customer's unpaid bills. */
export function ApplyAdvanceModal({ advance, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const keyFor = useIdempotentKey("advance-apply");
  const load = useCallback(() => openBills(advance.id), [advance.id]);
  const { data: bills } = useAsyncData(load, t("retail.failed"));
  const [billId, setBill] = useState("");
  const [amountMinor, setAmount] = useState("0");

  function choose(id: string) {
    setBill(id);
    const due = BigInt(bills?.find((b) => b.id === id)?.dueMinor ?? "0");
    const left = BigInt(advance.amountMinor) - BigInt(advance.usedMinor);
    setAmount((due < left ? due : left).toString());
  }

  async function apply() {
    try {
      const body = { billId, amountMinor };
      await applyAdvance(advance.id, {
        ...body,
        idempotencyKey: keyFor(body),
      });
      onDone();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("retail.failed"), "error");
    }
  }
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("retail.billing.apply")}
      footer={
        <Button
          variant="primary"
          disabled={!billId || amountMinor === "0"}
          onClick={() => void apply()}
        >
          {t("retail.save")}
        </Button>
      }
    >
      <Select
        label={t("retail.billing.bill")}
        value={billId}
        options={[
          { value: "", label: t("retail.choose") },
          ...(bills ?? []).map((b) => ({ value: b.id, label: b.number })),
        ]}
        onChange={(e) => choose(e.target.value)}
      />
      <MoneyInput
        label={t("retail.total")}
        currency={advance.currency}
        value={amountMinor}
        onChange={setAmount}
      />
    </Modal>
  );
}
