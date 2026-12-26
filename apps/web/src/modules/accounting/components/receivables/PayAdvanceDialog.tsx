import { useCallback, useRef, useState } from "react";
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
import { listParties } from "../../api/documents";
import { payAdvance } from "../../api/receivables";
import { listWithholdingSections } from "../../api/withholding";

type Props = { currency: string; onClose: () => void; onDone: () => void };
const EMPTY = { partyId: "", sectionCode: "", moneyLedgerId: "" };

/** Pays a supplier ahead of a bill, with TDS deducted in the same voucher. */
export function PayAdvanceDialog({ currency, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const key = useRef(`advance-${crypto.randomUUID()}`);
  const load = useCallback(
    () =>
      Promise.all([listParties(), listWithholdingSections(), getCashLedgers()]),
    [],
  );
  const { data } = useAsyncData(load, t("accounting.loadFailed"));
  const [picked, setPicked] = useState(EMPTY);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState("");
  const [saving, setSaving] = useState(false);
  const [parties, sections, ledgers] = data ?? [{ rows: [] }, [], []];
  const choices = {
    partyId: parties.rows
      .filter((p) => p.isActive && p.payableLedgerId)
      .map((p) => ({ value: p.id, label: p.name })),
    sectionCode: sections
      .filter((s) => s.isActive && s.kind === "tds")
      .map((s) => ({ value: s.code, label: `${s.code} · ${s.name}` })),
    moneyLedgerId: ledgers.map((l) => ({ value: l.id, label: l.name })),
  };

  async function submit() {
    if (Object.values(picked).some((v) => !v) || BigInt(amount || "0") <= 0n) {
      showToast(t("accounting.bills.settle.incomplete"), "error");
      return;
    }
    setSaving(true);
    try {
      const made = await payAdvance({
        ...picked,
        date,
        amountMinor: amount,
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
      title={t("accounting.advances.payTitle")}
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
            {t("accounting.advances.payTitle")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {(["partyId", "sectionCode", "moneyLedgerId"] as const).map((name) => (
          <Select
            key={name}
            label={t(`accounting.advances.pick.${name}`)}
            value={picked[name]}
            options={[
              { value: "", label: t("accounting.bills.settle.choose") },
              ...choices[name],
            ]}
            onChange={(e) =>
              setPicked((now) => ({ ...now, [name]: e.target.value }))
            }
          />
        ))}
        <Input
          type="date"
          label={t("accounting.reports.date")}
          value={date}
          onChange={(e) => setDate(e.target.value)}
        />
        <MoneyInput
          label={t("accounting.advances.gross")}
          currency={currency}
          value={amount}
          onChange={setAmount}
        />
      </div>
    </Modal>
  );
}
