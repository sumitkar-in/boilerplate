import { useState } from "react";
import { useTranslation } from "react-i18next";
import { FileDown } from "lucide-react";
import { Button, useToast } from "@boilerplate/ui-common";
import { exportFile, type ExportFormat } from "../api/exports";

type Props = {
  resource: string;
  query: object;
  /** Reports that already print a formatted PDF leave it out here. */
  formats?: ExportFormat[];
  disabled?: boolean;
};

/** Exports the whole filtered report, not only the page on screen. */
export function ExportButtons({
  resource,
  query,
  formats = ["csv", "xlsx", "pdf"],
  disabled,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [busy, setBusy] = useState<ExportFormat | null>(null);

  async function run(format: ExportFormat) {
    setBusy(format);
    try {
      await exportFile(resource, format, query);
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.exports.failed"),
        "error",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="flex flex-wrap justify-end gap-2">
      {formats.map((format) => (
        <Button
          key={format}
          size="sm"
          variant="outline"
          isLoading={busy === format}
          disabled={disabled || busy !== null}
          onClick={() => void run(format)}
        >
          <FileDown size={14} aria-hidden="true" />
          {t(`accounting.exports.${format}`)}
        </Button>
      ))}
    </div>
  );
}
