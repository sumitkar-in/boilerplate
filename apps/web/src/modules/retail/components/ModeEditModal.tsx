import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, Modal, SearchableSelect } from "@boilerplate/ui-common";
import type { PaymentMode, PaymentModeKind } from "../api/retail";
import { ModeKindSelect } from "./ModeKindSelect";

type Props = {
  mode: PaymentMode;
  ledgerOptions: Array<{ value: string; label: string }>;
  onClose: () => void;
  onSave: (patch: Partial<PaymentMode>) => Promise<void>;
};

export function ModeEditModal({ mode, ledgerOptions, onClose, onSave }: Props) {
  const { t } = useTranslation();
  const [name, setName] = useState(mode.name);
  const [ledgerId, setLedgerId] = useState(mode.ledgerId);
  const [kind, setKind] = useState<PaymentModeKind>(mode.kind);
  const [vpa, setVpa] = useState(mode.upiVpa ?? "");
  const [payee, setPayee] = useState(mode.upiPayeeName ?? "");
  const [saving, setSaving] = useState(false);
  const upi = kind === "upi";

  async function save() {
    setSaving(true);
    await onSave({
      name: name.trim(),
      ledgerId,
      kind,
      upiVpa: upi ? vpa.trim() || null : null,
      upiPayeeName: upi ? payee.trim() || null : null,
    });
    setSaving(false);
  }

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={`${mode.name} (${mode.code})`}
      maxWidth="480px"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("retail.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={saving || !name.trim() || !ledgerId}
            onClick={() => void save()}
          >
            {t("retail.save")}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3 [&_.ui-field]:mb-0">
        <Input
          label={t("retail.settings.modeName")}
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <SearchableSelect
          label={t("retail.settings.modeLedger")}
          value={ledgerId}
          options={ledgerOptions}
          onValueChange={setLedgerId}
        />
        <ModeKindSelect value={kind} onChange={setKind} />
        {upi && (
          <>
            <Input
              label={t("retail.pay.vpa")}
              value={vpa}
              onChange={(e) => setVpa(e.target.value)}
            />
            <Input
              label={t("retail.pay.payee")}
              value={payee}
              onChange={(e) => setPayee(e.target.value)}
            />
          </>
        )}
      </div>
    </Modal>
  );
}
