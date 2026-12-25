import { useTranslation } from "react-i18next";
import { ShareDialog } from "../../retail";
import { emailDocument, type SalesDocument } from "../api";

export function DocumentShare({
  doc,
  onClose,
}: {
  doc: SalesDocument;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <ShareDialog
      title={t("sales.shareTitle", { number: doc.number })}
      message={t("sales.shareMessage", {
        number: doc.number,
        date: doc.documentDate,
      })}
      send={(to) => emailDocument(doc.id, to)}
      pdfPath={`/sales/documents/${doc.id}/pdf`}
      fileName={doc.number}
      onClose={onClose}
    />
  );
}
