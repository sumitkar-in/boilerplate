import { useCallback, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { NOTE_REASONS, type NoteReason } from "@boilerplate/contracts";
import {
  Button,
  ErrorState,
  Input,
  Modal,
  Select,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { createNote, raiseNote, returnable } from "../../api/notes";
import { NoteItems } from "./NoteItems";

type Props = {
  voucherId: string;
  title: string;
  onClose: () => void;
  onDone: () => void;
};

/** Raises a credit or debit note against the items of one invoice or bill. */
export function NoteDialog({ voucherId, title, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const key = useRef(`note-${crypto.randomUUID()}`);
  const load = useCallback(() => returnable(voucherId), [voucherId]);
  const { data, error } = useAsyncData(load, t("accounting.loadFailed"));
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState<NoteReason>("return");
  const [amounts, setAmounts] = useState<Record<number, string>>({});
  const [saving, setSaving] = useState(false);
  const items = Object.entries(amounts)
    .filter(([, amountMinor]) => Number(amountMinor) > 0)
    .map(([itemNo, amountMinor]) => ({ itemNo: Number(itemNo), amountMinor }));

  async function submit() {
    // The amount fields commit on blur, so the button stays enabled and the check happens here.
    if (!items.length) {
      showToast(t("accounting.registers.note.needAmount"), "error");
      return;
    }
    setSaving(true);
    try {
      const body = {
        originalVoucherId: voucherId,
        date,
        reason,
        idempotencyKey: key.current,
        items,
      };
      if (data?.needsApproval) {
        await raiseNote(body);
        showToast(t("accounting.drafts.done.submit"), "success");
      } else {
        const { number } = await createNote(body);
        showToast(t("accounting.registers.note.created", { number }), "success");
      }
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
            disabled={saving || !data}
            onClick={() => void submit()}
          >
            {t(data?.needsApproval ? "accounting.drafts.submit" : "accounting.registers.note.post")}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {error && <ErrorState title={error} />}
        <Input
          type="date"
          label={t("accounting.reports.date")}
          value={date}
          min={data?.date}
          onChange={(e) => setDate(e.target.value)}
        />
        <Select
          label={t("accounting.registers.note.reason")}
          value={reason}
          options={NOTE_REASONS.map((r) => ({
            value: r,
            label: t(`accounting.registers.note.reasons.${r}`),
          }))}
          onChange={(e) => setReason(e.target.value as NoteReason)}
        />
        {data && (
          <NoteItems source={data} amounts={amounts} onChange={setAmounts} />
        )}
      </div>
    </Modal>
  );
}
