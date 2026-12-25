import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAccess, useToast } from "@boilerplate/ui-common";
import {
  enqueueInventoryCsvExport,
  enqueueInventoryCsvImport,
  inventoryCsvFile,
  inventoryCsvJob,
} from "../api/reports";

const POLL_MS = 1000;
const POLLS = 120;

type Props = {
  exports?: "categories" | "items" | "stock-on-hand";
  imports: "categories" | "items" | "opening-stock";
  onImported: () => void;
};

/** A list out to a CSV file and back in; the worker does both. */
export function InventoryCsv({ exports, imports, onImported }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canConfigure } = useAccess();
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  async function finished(jobId: string) {
    for (let i = 0; i < POLLS; i += 1) {
      const job = await inventoryCsvJob(jobId);
      if (job.state === "completed") return job.result ?? {};
      if (job.state === "failed") throw new Error(job.failedReason);
      await new Promise((done) => setTimeout(done, POLL_MS));
    }
    throw new Error(t("inventory.csv.slow"));
  }
  async function run(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("inventory.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }
  const download = (resource: NonNullable<Props["exports"]>) =>
    run(async () => {
      const { jobId } = await enqueueInventoryCsvExport(resource);
      await finished(jobId);
      const link = document.createElement("a");
      link.href = URL.createObjectURL(await inventoryCsvFile(jobId));
      link.download = `${resource}.csv`;
      link.click();
      URL.revokeObjectURL(link.href);
    });
  const upload = (picked?: File) =>
    picked &&
    run(async () => {
      const { jobId } = await enqueueInventoryCsvImport(
        imports,
        await picked.text(),
      );
      const { imported = 0, skipped = 0, errors = [] } = await finished(jobId);
      showToast(
        [
          t("inventory.csv.imported", { total: imported, skipped }),
          ...errors.slice(0, 3).map((e) => `${e.row}: ${e.message}`),
        ].join(" "),
        errors.length ? "error" : "success",
      );
      onImported();
    });
  return (
    <>
      {exports && (
        <Button
          size="sm"
          disabled={busy}
          onClick={() => void download(exports)}
        >
          {t("inventory.csv.export")}
        </Button>
      )}
      {canConfigure && (
        <Button
          size="sm"
          disabled={busy}
          title={t(`inventory.csv.columns.${imports}`)}
          onClick={() => file.current?.click()}
        >
          {t(`inventory.csv.import.${imports}`)}
        </Button>
      )}
      <input
        ref={file}
        type="file"
        accept=".csv,text/csv"
        hidden
        data-testid={`csv-${imports}`}
        onChange={(e) => {
          void upload(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </>
  );
}
