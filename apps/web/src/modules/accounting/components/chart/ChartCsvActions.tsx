import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CsvActionButtons, useToast } from "@boilerplate/ui-common";
import { exportFile, startImport } from "../../api/exports";
import {
  waitForPartyJob as waitForJob,
  type PartyCsvSummary as CsvSummary,
} from "../../api/partiesCsv";

type Props = { canImport: boolean; onImported: () => void };

/** Ledger list as CSV or Excel, in and out. A ledger whose code exists is left alone on import. */
export function ChartCsvActions({ canImport, onImported }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    try {
      await task();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.parties.csv.failed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  const importFile = (file: File) =>
    run(async () => {
      const { jobId } = await startImport("ledgers", file);
      const summary = (await waitForJob(jobId)).result as CsvSummary;
      const first = summary.errors[0];
      showToast(
        t("accounting.parties.csv.summary", {
          created: summary.created,
          existing: summary.existing,
          skipped: summary.skipped,
        }) +
          (first
            ? ` ${t("accounting.parties.csv.firstError", { line: first.line, message: first.message })}`
            : ""),
        summary.skipped ? "info" : "success",
      );
      onImported();
    });

  return (
    <CsvActionButtons
      accept=".csv,text/csv,.xlsx"
      canImport={canImport}
      busy={busy}
      importLabel={t("accounting.parties.csv.import")}
      exportLabel={t("accounting.parties.csv.export")}
      onImportFile={(file) => void importFile(file)}
      onExport={() => void run(() => exportFile("ledgers", "csv", {}))}
    />
  );
}
