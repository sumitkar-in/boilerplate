import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Button,
  Modal,
  MoneyInput,
  Select,
  useAsyncData,
  useToast,
  localDay,
} from "@boilerplate/ui-common";
import { adjustItc, type ItcKind, type ItcLine } from "../../api/itc";
import { listLedgers } from "../../api/documents";

type Props = {
  line: ItcLine;
  kind: ItcKind;
  onClose: () => void;
  onDone: () => void;
};

export function ItcDialog({ line, kind, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [amount, setAmount] = useState(
    kind === "reclaim"
      ? line.reclaimableMinor
      : line.giveBackMinor !== "0"
        ? line.giveBackMinor
        : line.reversibleMinor,
  );
  const [date, setDate] = useState(() => localDay());
  const [reason, setReason] = useState("");
  const [ledgerId, setLedger] = useState("");
  // One key per dialog, so a second click repeats the first request.
  const key = useRef(crypto.randomUUID());
  const load = useCallback(
    async () =>
      (await listLedgers()).rows.filter((l) => l.nature === "expense"),
    [],
  );
  const { data: ledgers } = useAsyncData(load, t("accounting.loadFailed"));

  async function save() {
    try {
      const result = await adjustItc(line.id, kind, {
        amountMinor: amount,
        date,
        reason: reason.trim(),
        idempotencyKey: key.current,
        expenseLedgerId: kind === "reverse" ? ledgerId : undefined,
      });
      showToast(
        t(`accounting.itc.${result.posted ? "posted" : "waiting"}`),
        "success",
      );
      onDone();
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.drafts.failed"),
        "error",
      );
    }
  }
  const ready =
    Boolean(amount && amount !== "0" && date && reason.trim()) &&
    (kind === "reclaim" || Boolean(ledgerId));

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`${t(`accounting.itc.${kind}`)} · ${line.number} ${line.component}`}
    >
      <div className="flex flex-col gap-3 text-sm">
        <MoneyInput
          label={t("accounting.documents.amount")}
          currency={line.currency}
          value={amount}
          onChange={setAmount}
        />
        <label>
          {t("accounting.itc.date")}
          <input
            type="date"
            className="ui-input"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        {kind === "reverse" && (
          <Select
            label={t("accounting.itc.expense")}
            value={ledgerId}
            options={[
              { value: "", label: t("accounting.documents.selectLedger") },
              ...(ledgers ?? []).map((l) => ({
                value: l.id,
                label: `${l.code} ${l.name}`,
              })),
            ]}
            onChange={(e) => setLedger(e.target.value)}
          />
        )}
        <label>
          {t("accounting.itc.reason")}
          <input
            className="ui-input"
            maxLength={200}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <div>
          <Button
            variant="primary"
            disabled={!ready}
            onClick={() => void save()}
          >
            {t(`accounting.itc.${kind}`)}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
