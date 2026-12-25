import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CsvActionButtons, useToast } from "@boilerplate/ui-common";
import { startImport } from "../../api/exports";
import {
  waitForPartyJob as waitForJob,
  type PartyCsvSummary as CsvSummary,
} from "../../api/partiesCsv";

/** Voucher lines from CSV or Excel become drafts; nothing is posted by an import. */
export function DraftImportButton({ onImported }: { onImported: () => void }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  async function run(file: File) {
    setBusy(true);
    try {
      const { jobId } = await startImport("voucher-drafts", file);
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
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.parties.csv.failed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <span title={t("accounting.draftImport.help")}>
      <CsvActionButtons
        accept=".csv,text/csv,.xlsx"
        canImport
        busy={busy}
        importLabel={t("accounting.parties.csv.import")}
        onImportFile={(file) => void run(file)}
      />
    </span>
  );
}
