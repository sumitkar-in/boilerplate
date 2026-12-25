import { useTranslation } from "react-i18next";
import { Paperclip } from "lucide-react";
import { Button, useToast } from "@boilerplate/ui-common";
import { claimReceipt } from "../api/claims";
import { saveBlob } from "./money";

export function ReceiptButton({ id }: { id: string }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  async function open() {
    try {
      saveBlob(await claimReceipt(id), "receipt");
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("payroll.loadFailed"),
        "error",
      );
    }
  }
  return (
    <Button size="sm" variant="ghost" onClick={() => void open()}>
      <Paperclip size={14} aria-hidden="true" />
      {t("payroll.claims.receipt")}
    </Button>
  );
}
