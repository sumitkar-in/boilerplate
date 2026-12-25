import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Paperclip } from "lucide-react";
import { Button, Modal } from "@boilerplate/ui-common";
import { AttachmentsPanel } from "./AttachmentsPanel";

/** The documents of a posted voucher. They can be added, never removed. */
export function AttachmentsButton({ voucherId }: { voucherId: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        aria-label={t("accounting.attachments.title")}
        onClick={() => setOpen(true)}
      >
        <Paperclip size={14} aria-hidden="true" />
      </Button>
      {open && (
        <Modal
          isOpen
          onClose={() => setOpen(false)}
          title={t("accounting.attachments.title")}
        >
          <AttachmentsPanel subjectType="voucher" subjectId={voucherId} canAdd />
        </Modal>
      )}
    </>
  );
}
