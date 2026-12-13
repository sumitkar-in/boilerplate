import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, Modal, Select, useToast } from "@boilerplate/ui-common";
import { StockLinesEditor } from "./StockLinesEditor";
import { blankLine, toApiLines, type StockLine } from "./stockLine";
import { postStockDocument, type StockDocType } from "../api/stock";

const TYPES: StockDocType[] = [
  "opening",
  "receipt",
  "issue",
  "consumption",
  "adjustment",
];
const today = () => new Date().toISOString().slice(0, 10);

/** A stock document with any number of lines. A retry of the same content keeps its key, so it cannot post twice. */
export function StockDocumentModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("inventory.loadFailed");
  const attempt = useRef<{ body: string; key: string } | null>(null);
  const [type, setType] = useState<StockDocType>("receipt");
  const [date, setDate] = useState(today());
  const [currency, setCurrency] = useState("");
  const [narration, setNarration] = useState("");
  const [lines, setLines] = useState<StockLine[]>([blankLine()]);
  const [saving, setSaving] = useState(false);

  async function submit() {
    setSaving(true);
    try {
      const fields = {
        documentDate: date,
        narration: narration.trim() || undefined,
        currency: currency.trim() || undefined,
        lines: toApiLines(type, lines),
      };
      const body = JSON.stringify([type, fields]);
      if (attempt.current?.body !== body) {
        attempt.current = { body, key: `stk-${crypto.randomUUID()}` };
      }
      await postStockDocument(type, {
        ...fields,
        idempotencyKey: attempt.current.key,
      });
      showToast(t("inventory.saved"), "success");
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
      title={t("inventory.documents.new")}
      maxWidth="60rem"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {t("inventory.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={saving}
            onClick={() => void submit()}
          >
            {t("inventory.save")}
          </Button>
        </>
      }
    >
      <div className="grid grid-cols-2 gap-3">
        <Select
          label={t("inventory.documents.type")}
          value={type}
          options={TYPES.map((x) => ({
            value: x,
            label: t(`inventory.documents.types.${x}`),
          }))}
          onChange={(e) => setType(e.target.value as StockDocType)}
        />
        <Input
          label={t("inventory.documents.date")}
          value={date}
          placeholder="YYYY-MM-DD"
          onChange={(e) => setDate(e.target.value)}
        />
        <Input
          label={t("inventory.documents.currency")}
          value={currency}
          onChange={(e) => setCurrency(e.target.value)}
        />
        <Input
          label={t("inventory.counts.narration")}
          value={narration}
          onChange={(e) => setNarration(e.target.value)}
        />
      </div>
      <StockLinesEditor lines={lines} type={type} onChange={setLines} />
    </Modal>
  );
}
