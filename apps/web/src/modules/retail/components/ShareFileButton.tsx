import { useEffect, useState } from "react";
import { Share2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button, useToast } from "@boilerplate/ui-common";
import { apiDownload } from "../../../core/api-client";

type Props = { path: string; fileName: string; message: string };

const pdfFile = (blob: Blob, name: string) =>
  new File([blob], `${name}.pdf`, { type: "application/pdf" });

/** Shown only where the browser can share files; elsewhere the user prints or downloads the PDF. */
export function ShareFileButton({ path, fileName, message }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const supported = Boolean(
    navigator.canShare?.({ files: [pdfFile(new Blob(), "probe")] }),
  );

  // Fetched ahead: a browser only opens the share sheet straight from the click.
  useEffect(() => {
    if (!supported) return;
    apiDownload(path)
      .then((blob) => setFile(pdfFile(blob, fileName)))
      .catch(() => showToast(t("retail.failed"), "error"));
  }, [supported, path, fileName, showToast, t]);

  if (!supported) return null;
  const share = () =>
    navigator
      .share({ files: [file!], text: message })
      // Closing the sheet rejects too; that is not a failure.
      .catch(() => undefined);
  return (
    <Button variant="outline" disabled={!file} onClick={() => void share()}>
      <Share2 size={14} aria-hidden="true" />
      {t("retail.share.file")}
    </Button>
  );
}
