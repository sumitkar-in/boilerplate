import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, Modal, Select } from "@boilerplate/ui-common";

const REASONS = ["1", "2", "3", "4"] as const;

/** Why an IRN or e-way bill is being cancelled, as the government portal asks. */
export function CancelIrnModal({
  type,
  documentNo,
  onClose,
  onSend,
}: {
  type: "einvoice" | "ewaybill";
  documentNo: string;
  onClose: () => void;
  onSend: (reasonCode: string, remarks: string) => void;
}) {
  const { t } = useTranslation();
  const [reasonCode, setReason] = useState<string>("2");
  const [remarks, setRemarks] = useState("");
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t(`accounting.einvoice.cancelTitle.${type}`, { documentNo })}
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("accounting.receivables.cancel")}
          </Button>
          <Button
            variant="danger"
            disabled={!remarks.trim()}
            onClick={() => onSend(reasonCode, remarks.trim())}
          >
            {t(`accounting.einvoice.cancelAction.${type}`)}
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm">{t(`accounting.einvoice.cancelNote.${type}`)}</p>
        <Select
          label={t("accounting.einvoice.reason")}
          value={reasonCode}
          options={REASONS.map((r) => ({
            value: r,
            label: t(`accounting.einvoice.reasons.${type}.${r}`),
          }))}
          onChange={(e) => setReason(e.target.value)}
        />
        <Input
          label={t("accounting.einvoice.remarks")}
          value={remarks}
          maxLength={100}
          onChange={(e) => setRemarks(e.target.value)}
        />
      </div>
    </Modal>
  );
}
