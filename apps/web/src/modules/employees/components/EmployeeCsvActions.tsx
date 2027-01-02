import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Columns3 } from "lucide-react";
import { Button, CsvActionButtons, useToast } from "@boilerplate/ui-common";
import {
  downloadEmployeeExport,
  startEmployeeExport,
  startEmployeeImport,
  waitForEmployeeCsvJob,
  type EmployeeImportSummary,
} from "../api";

type EmployeeCsvActionsProps = {
  search: string;
  departmentId: string;
  onImported: () => void;
  onColumnsClick: () => void;
};

/**
 * Full-dataset CSV export/import — enqueued to the worker service and
 * polled to completion, unlike the table's built-in "Export CSV" which
 * only covers the currently loaded page.
 */
export function EmployeeCsvActions({
  search,
  departmentId,
  onImported,
  onColumnsClick,
}: EmployeeCsvActionsProps) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);

  async function handleExport() {
    setIsExporting(true);
    try {
      const { jobId } = await startEmployeeExport({
        search: search.trim() || undefined,
        departmentId: departmentId || undefined,
      });
      await waitForEmployeeCsvJob(jobId);
      const blob = await downloadEmployeeExport(jobId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "employees.csv";
      link.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t("employees.exportFailed"),
        "error",
      );
    } finally {
      setIsExporting(false);
    }
  }

  async function handleImportFile(file: File) {
    setIsImporting(true);
    try {
      const csv = await file.text();
      const { jobId } = await startEmployeeImport(csv);
      const status = await waitForEmployeeCsvJob(jobId);
      const summary = status.result as EmployeeImportSummary;
      showToast(
        t("employees.importSummary", {
          created: summary.created,
          updated: summary.updated,
          skipped: summary.skipped,
        }),
        summary.skipped > 0 ? "info" : "success",
      );
      onImported();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : t("employees.importFailed"),
        "error",
      );
    } finally {
      setIsImporting(false);
    }
  }

  return (
    <div className="flex max-md:flex-wrap items-center gap-2">
      <CsvActionButtons
        busy={isExporting || isImporting}
        importLabel={
          isImporting ? t("employees.importing") : t("employees.importCsv")
        }
        exportLabel={
          isExporting ? t("employees.exporting") : t("employees.exportAll")
        }
        onImportFile={(file) => void handleImportFile(file)}
        onExport={() => void handleExport()}
      />
      <Button size="sm" variant="outline" onClick={onColumnsClick}>
        <Columns3 size={14} aria-hidden="true" />
        {t("employees.columnsButton")}
      </Button>
    </div>
  );
}
