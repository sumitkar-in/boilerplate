import { useTranslation } from "react-i18next";
import { Button, Input, Modal, Select } from "@boilerplate/ui-common";
import type { SalesDocument } from "../api";
import { ConvertStock } from "./ConvertStock";
import { useConvert } from "./useConvert";

type Props = {
  doc: SalesDocument;
  onClose: () => void;
  onDone: () => void;
};

/** Makes the next document, or the bill or purchase, from this one. */
export function ConvertModal({ doc, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const form = useConvert(doc, () => {
    onDone();
    onClose();
  });
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("sales.convertTitle", { number: doc.number })}
      footer={
        <Button
          variant="primary"
          disabled={!form.canConvert}
          onClick={() => void form.convert()}
        >
          {t("sales.convert")}
        </Button>
      }
    >
      <Select
        label={t("sales.into")}
        value={form.to}
        options={form.targets.map((x) => ({
          value: x,
          label: t(`sales.kind.${x}`),
        }))}
        onChange={(e) => form.setTo(e.target.value)}
      />
      <Input
        label={t("sales.date")}
        type="date"
        value={form.date}
        onChange={(e) => form.setDate(e.target.value)}
      />
      {form.to === "purchase" && (
        <Input
          label={t("sales.supplierBillNo")}
          value={form.supplierBillNo}
          onChange={(e) => form.setSupplierBillNo(e.target.value)}
        />
      )}
      {form.to === "delivery_challan" && (
        <p className="text-sm text-[var(--text-muted)]">
          {t("sales.challanNoStock")}
        </p>
      )}
      {form.to === "bill" && <ConvertStock doc={doc} form={form} />}
    </Modal>
  );
}
