import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Input,
  Modal,
  MoneyDisplay,
  Select,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { listLedgers } from "../../api/documents";
import { bookLine, type StatementLine } from "../../api/reconciliation";

type Props = {
  line: StatementLine;
  currency: string;
  onClose: () => void;
  onDone: () => void;
};

/** Records a charge, interest or other movement the bank shows and the books do not, and matches it. */
export function BookLineDialog({ line, currency, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const key = useRef(crypto.randomUUID());
  const { data } = useAsyncData(listLedgers, t("accounting.loadFailed"));
  const [ledger, setLedger] = useState("");
  const [narration, setNarration] = useState(line.description);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    try {
      const made = await bookLine(line.id, {
        ledgerId: ledger,
        narration,
        idempotencyKey: key.current,
      });
      showToast(
        t("accounting.bills.settle.done", { number: made.number }),
        "success",
      );
      onDone();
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
      title={t("accounting.suggestions.book")}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("accounting.receivables.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={saving || !ledger}
            onClick={() => void submit()}
          >
            {t("accounting.suggestions.book")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <p className="text-sm">
          {line.lineDate} ·{" "}
          <MoneyDisplay minorUnits={line.amountMinor} currency={currency} />
        </p>
        <Select
          label={t("accounting.reports.ledger")}
          value={ledger}
          options={[
            { value: "", label: t("accounting.bills.settle.choose") },
            ...(data?.rows ?? []).map((l) => ({
              value: l.id,
              label: `${l.code} ${l.name}`,
            })),
          ]}
          onChange={(e) => setLedger(e.target.value)}
        />
        <Input
          label={t("accounting.reports.narration")}
          value={narration}
          maxLength={255}
          onChange={(e) => setNarration(e.target.value)}
        />
      </div>
    </Modal>
  );
}
