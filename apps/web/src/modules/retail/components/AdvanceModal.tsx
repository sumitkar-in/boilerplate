import { useState } from "react";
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
import { useIdempotentKey } from "../../../core/hooks/useIdempotentKey";
import { addAdvance } from "../api/billing";
import { customerRefs } from "../api/refs";
import { listModes } from "../api/retail";
import { useBaseCurrency } from "./useBaseCurrency";

type Props = { onClose: () => void; onDone: () => void };

export function AdvanceModal({ onClose, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("retail.failed");
  const keyFor = useIdempotentKey("advance");
  const currency = useBaseCurrency();
  const { data: customers } = useAsyncData(customerRefs, failed);
  const { data: modes } = useAsyncData(listModes, failed);
  const [partyId, setPartyId] = useState("");
  const [modeId, setModeId] = useState("");
  const [amountMinor, setAmount] = useState("0");
  const [reference, setReference] = useState("");
  const [advanceDate, setDate] = useState(
    new Date().toLocaleDateString("en-CA"),
  );
  const [saving, setSaving] = useState(false);
  const pick = (
    list: Array<{ id: string; name: string }> | null | undefined,
  ) => [
    { value: "", label: t("retail.choose") },
    ...(list ?? []).map((x) => ({ value: x.id, label: x.name })),
  ];

  async function save() {
    setSaving(true);
    try {
      const body = {
        advanceDate,
        partyId,
        modeId,
        amountMinor,
        ...(reference.trim() ? { reference: reference.trim() } : {}),
      };
      await addAdvance({ ...body, idempotencyKey: keyFor(body) });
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
      title={t("retail.billing.newAdvance")}
      footer={
        <Button
          variant="primary"
          disabled={!partyId || !modeId || amountMinor === "0" || saving}
          onClick={() => void save()}
        >
          {t("retail.save")}
        </Button>
      }
    >
      <Select
        label={t("retail.counter.customer")}
        value={partyId}
        options={pick(customers)}
        onChange={(e) => setPartyId(e.target.value)}
      />
      <Select
        label={t("retail.billing.paidBy")}
        value={modeId}
        options={pick(modes)}
        onChange={(e) => setModeId(e.target.value)}
      />
      <MoneyInput
        label={t("retail.total")}
        currency={currency}
        value={amountMinor}
        onChange={setAmount}
      />
      <Input
        label={t("retail.date")}
        type="date"
        value={advanceDate}
        onChange={(e) => setDate(e.target.value)}
      />
      <Input
        label={t("retail.pay.reference")}
        value={reference}
        maxLength={64}
        onChange={(e) => setReference(e.target.value)}
      />
    </Modal>
  );
}
