import { Printer } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, useToast } from "@boilerplate/ui-common";
import { openPdf } from "../pdf";

type Props = {
  /** The API path of the PDF, for example `/accounting/vouchers/<id>/pdf`; the backend draws it. */
  path: string;
  label?: string;
  size?: "sm" | "md";
  variant?: "primary" | "outline" | "ghost" | "secondary";
};

/** One button for every printable document: it opens the PDF the backend PDF engine makes (company letterhead included). */
export function PdfButton({
  path,
  label,
  size = "sm",
  variant = "outline",
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const open = () =>
    openPdf(path).catch((e: unknown) =>
      showToast(
        e instanceof Error && e.message ? e.message : t("common.pdfFailed"),
        "error",
      ),
    );
  return (
    <Button variant={variant} size={size} onClick={() => void open()}>
      <Printer size={14} aria-hidden="true" />
      {label ?? t("common.print")}
    </Button>
  );
}
