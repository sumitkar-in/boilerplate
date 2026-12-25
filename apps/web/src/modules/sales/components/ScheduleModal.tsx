import { useTranslation } from "react-i18next";
import { Button, Modal } from "@boilerplate/ui-common";
import { LineEditor } from "./LineEditor";
import { ScheduleFields } from "./ScheduleFields";
import { useScheduleForm } from "./useScheduleForm";

type Props = { onClose: () => void; onSaved: () => void };

export function ScheduleModal({ onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const form = useScheduleForm(() => {
    onSaved();
    onClose();
  });
  return (
    <Modal
      isOpen
      onClose={onClose}
      title={t("sales.newSchedule")}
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
      <ScheduleFields form={form} />
      <LineEditor cart={form.cart} onChange={form.setCart} />
    </Modal>
  );
}
