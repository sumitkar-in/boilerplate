import { useTranslation } from "react-i18next";
import { Button, useAccess, useToast } from "@boilerplate/ui-common";
import { PdfButton } from "../../../core/components/PdfButton";
import { cancelDocument, type SalesDocument } from "../api";
import { ApprovalButtons } from "./ApprovalButtons";

type Props = {
  doc: SalesDocument;
  reload: () => unknown;
  onEdit: () => void;
  onConvert: () => void;
  onShare: () => void;
};

export function DocumentActions(p: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canWrite, canConfigure } = useAccess();
  const open = p.doc.status === "open";
  const cancel = () =>
    cancelDocument(p.doc.id)
      .then(p.reload)
      .catch((e: unknown) =>
        showToast(e instanceof Error ? e.message : t("sales.failed"), "error"),
      );
  return (
    <>
      <PdfButton path={`/sales/documents/${p.doc.id}/pdf`} variant="ghost" />
      {canWrite && (
        <Button size="sm" variant="ghost" onClick={p.onShare}>
          {t("sales.share")}
        </Button>
      )}
      {open && canWrite && (
        <>
          <Button size="sm" variant="ghost" onClick={p.onEdit}>
            {t("sales.edit")}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => void cancel()}>
            {t("sales.cancel")}
          </Button>
        </>
      )}
      {open && <ApprovalButtons doc={p.doc} reload={p.reload} />}
      {open && canConfigure && (
        <Button size="sm" variant="ghost" onClick={p.onConvert}>
          {t("sales.convert")}
        </Button>
      )}
    </>
  );
}
