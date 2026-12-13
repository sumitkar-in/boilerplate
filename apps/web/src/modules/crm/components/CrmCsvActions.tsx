import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CsvActionButtons, useToast } from "@boilerplate/ui-common";
import {
  downloadCsv,
  startCsvExport,
  startCsvImport,
  waitForCsvJob,
  type CsvImportSummary,
  type CsvResource,
  type ListParams,
} from "../api";

type Props = {
  resource: CsvResource;
  query: ListParams;
  onImported: () => void;
};

/** Full-dataset CSV export/import, enqueued to the worker and polled to completion. */
export function CrmCsvActions({ resource, query, onImported }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  async function run(task: () => Promise<void>) {
    setBusy(true);
    try {
      await task();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("crm.csvFailed"), "error");
    } finally {
      setBusy(false);
    }
  }

  const exportCsv = () =>
    run(async () => {
      const { jobId } = await startCsvExport(resource, {
        search: query.search,
        filters: query.filters,
      });
      await waitForCsvJob(jobId);
      const url = URL.createObjectURL(await downloadCsv(jobId));
      const link = document.createElement("a");
      link.href = url;
      link.download = `crm-${resource}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    });

  const importCsv = (file: File) =>
    run(async () => {
      if (resource === "deals") return;
      const { jobId } = await startCsvImport(resource, await file.text());
      const summary = (await waitForCsvJob(jobId)).result as CsvImportSummary;
      showToast(
        t("crm.importSummary", {
          created: summary.created,
          skipped: summary.skipped,
        }),
        summary.skipped ? "info" : "success",
      );
      onImported();
    });

  return (
    <CsvActionButtons
      canImport={resource !== "deals"}
      busy={busy}
      importLabel={t("crm.importCsv")}
      exportLabel={t("crm.exportCsv")}
      onImportFile={(file) => void importCsv(file)}
      onExport={() => void exportCsv()}
    />
  );
}
