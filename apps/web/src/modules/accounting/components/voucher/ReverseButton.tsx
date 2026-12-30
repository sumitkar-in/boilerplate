import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Undo2 } from "lucide-react";
import { Button, Modal, useToast } from "@boilerplate/ui-common";
import { reverseVoucher } from "../../api/voucherList";

type Props = { id: string; number: string; onDone: () => void };

/** A posted voucher is corrected by a second voucher that undoes it, after a confirmation. */
export function ReverseButton({ id, number, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const key = useRef(`rev-${crypto.randomUUID()}`);
  const label = t("accounting.voucherList.reverse", { number });

  async function confirm() {
    setBusy(true);
    try {
      const made = await reverseVoucher(id, key.current);
      showToast(
        made.awaitingApproval
          ? t("accounting.documents.awaitingApproval")
          : t("accounting.voucherList.reversed", { number: made.number }),
        "success",
      );
      setOpen(false);
      onDone();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.documents.failed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Button
        size="sm"
        variant="ghost"
        aria-label={label}
        title={label}
        onClick={() => setOpen(true)}
      >
        <Undo2 size={14} aria-hidden="true" />
      </Button>
      {open && (
        <Modal isOpen onClose={() => setOpen(false)} title={label}>
          <p className="text-sm">{t("accounting.voucherList.reverseHelp")}</p>
          <div className="flex justify-end gap-2 pt-3">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {t("accounting.receivables.cancel")}
            </Button>
            <Button
              variant="danger"
              isLoading={busy}
              onClick={() => void confirm()}
            >
              {label}
            </Button>
          </div>
        </Modal>
      )}
    </>
  );
}
