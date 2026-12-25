import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CsvActionButtons, useToast } from "@boilerplate/ui-common";
import {
  startCostCentresExport,
} from "../../api/costCentres";
import {
  downloadPartiesCsv as downloadCsv,
  waitForPartyJob as waitForJob,
  type PartyCsvSummary as CsvSummary,
} from "../../api/partiesCsv";
import { startImport } from "../../api/exports";

type Props = { canImport: boolean; onImported: () => void };

/** Full-list CSV import and export of cost centres, both run by the worker. */
export function CostCentreCsvActions({ canImport, onImported }: Props) {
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

  const exportCsv = () =>
    run(async () => {
      const { jobId } = await startCostCentresExport();
      await waitForJob(jobId);
      const url = URL.createObjectURL(await downloadCsv(jobId));
      const link = document.createElement("a");
      link.href = url;
      link.download = "cost-centres.csv";
      link.click();
      URL.revokeObjectURL(url);
    });

  const importCsv = (file: File) =>
    run(async () => {
      const { jobId } = await startImport("cost-centres", file);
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
      onImportFile={(file) => void importCsv(file)}
      onExport={() => void exportCsv()}
    />
  );
}
