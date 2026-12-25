import { useTranslation } from "react-i18next";
import { Button, Modal } from "@boilerplate/ui-common";
import type { SalesDocumentKind } from "@boilerplate/contracts";
import type { SalesDocument } from "../api";
import { DocumentFields } from "./DocumentFields";
import { LineEditor } from "./LineEditor";
import { useDocumentForm } from "./useDocumentForm";

type Props = {
  kind: SalesDocumentKind;
  current?: SalesDocument;
  onClose: () => void;
  onSaved: () => void;
};

export function DocumentModal({ kind, current, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const form = useDocumentForm(kind, current, () => {
    onSaved();
    onClose();
  });
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={current?.number ?? t(`sales.new.${kind}`)}
      footer={
        <Button
          variant="primary"
          disabled={!form.canSave}
          onClick={() => void form.save()}
        >
          {t("sales.save")}
        </Button>
      }
    >
      <DocumentFields kind={kind} form={form} />
      <LineEditor
        cart={form.cart}
        onChange={form.setCart}
        buying={kind === "purchase_order"}
      />
    </Modal>
  );
}
