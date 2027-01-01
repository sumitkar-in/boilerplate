import { Button, CsvActionButtons, useToast } from "@boilerplate/ui-common";
import { FileJson } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { downloadExport, getCsvJob, startExport, startImport } from "../api";
import { useAction } from "../hooks/useAction";
import { saveBlob } from "./format";

const POLL_MS = 1000;
const MAX_POLLS = 120;

async function waitForJob(jobId: string, timeout: string) {
  for (let i = 0; i < MAX_POLLS; i += 1) {
    const job = await getCsvJob(jobId);
    if (job.state === "completed") return job;
    if (job.state === "failed") throw new Error(job.error ?? timeout);
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  throw new Error(timeout);
}

export function CsvActions({
  projectId,
  canImport,
  onImported,
}: {
  projectId: string;
  canImport: boolean;
  onImported: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const run = useAction();
  const [busy, setBusy] = useState(false);

  async function exportTasks(format: "csv" | "json") {
    const { jobId } = await startExport(projectId, format);
    await waitForJob(jobId, t("tasks.csvTimeout"));
    saveBlob(await downloadExport(jobId), `tasks.${format}`);
  }

  async function importCsv(file: File) {
    const { jobId } = await startImport(projectId, await file.text());
    const { result } = await waitForJob(jobId, t("tasks.csvTimeout"));
    const first = result?.errors?.[0];
    showToast(
      t("tasks.importSummary", {
        created: result?.created ?? 0,
        skipped: result?.skipped ?? 0,
      }) + (first ? ` (${first.line}: ${first.message})` : ""),
      first ? "info" : "success",
    );
    onImported();
  }

  const guard = (action: () => Promise<void>) => {
    setBusy(true);
    void run(action).finally(() => setBusy(false));
  };

  return (
    <div className="flex justify-end gap-2">
      <CsvActionButtons
        busy={busy}
        importLabel={t("tasks.importCsv")}
        exportLabel={t("tasks.exportCsv")}
        canImport={canImport}
        onImportFile={(file) => guard(() => importCsv(file))}
        accept=".csv,text/csv,.json,application/json"
        onExport={() => guard(() => exportTasks("csv"))}
      />
      <Button
        variant="outline"
        size="sm"
        disabled={busy}
        onClick={() => guard(() => exportTasks("json"))}
      >
        <FileJson size={14} aria-hidden="true" /> {t("tasks.exportJson")}
      </Button>
    </div>
  );
}
