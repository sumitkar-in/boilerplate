import { useTranslation } from "react-i18next";
import { PdfButton as UiPdfButton } from "@boilerplate/ui-common";
import { openPdf } from "../pdf";

type Props = {
  /** The API path of the PDF, for example `/accounting/vouchers/<id>/pdf`; the backend draws it. */
  path: string;
  label?: string;
  size?: "sm" | "md";
  variant?: "primary" | "outline" | "ghost" | "secondary";
};

/** Binds the UI kit's button to this app's PDF fetch and language. */
export function PdfButton({ path, label, size, variant }: Props) {
  const { t } = useTranslation();
  return (
    <UiPdfButton
      onOpen={() => openPdf(path)}
      label={label ?? t("common.print")}
      failedMessage={t("common.pdfFailed")}
      size={size}
      variant={variant}
    />
  );
}
