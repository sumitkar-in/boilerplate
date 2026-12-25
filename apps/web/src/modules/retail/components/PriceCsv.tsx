import { useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAccess, useToast } from "@boilerplate/ui-common";
import {
  priceCsvStatus,
  startPriceExport,
  startPriceImport,
} from "../api/customerExtras";

const POLL_MS = 1000;
const POLLS = 120;

async function finished(jobId: string) {
  for (let i = 0; i < POLLS; i += 1) {
    const job = await priceCsvStatus(jobId);
    if (job.state === "completed") return job.result ?? {};
    if (job.state === "failed") throw new Error(job.failedReason);
    await new Promise((done) => setTimeout(done, POLL_MS));
  }
  throw new Error("Timed out");
}

function save(csv: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  link.download = "special-prices.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

/** The price list out to a CSV file, and back in. */
export function PriceCsv({ onImported }: { onImported: () => void }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const { canConfigure } = useAccess();
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  async function run(work: () => Promise<void>) {
    setBusy(true);
    try {
      await work();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("retail.failed"), "error");
    } finally {
      setBusy(false);
    }
  }
  const download = () =>
    run(async () => {
      const { csv } = await finished((await startPriceExport()).jobId);
      save(csv ?? "");
    });
  const upload = (picked?: File) =>
    picked &&
    run(async () => {
      const { jobId } = await startPriceImport(await picked.text());
      const { imported = 0, errors = [] } = await finished(jobId);
      showToast(
        [
          t("retail.prices.imported", { count: imported }),
          ...errors.slice(0, 3).map((e) => `${e.row}: ${e.message}`),
        ].join(" "),
        errors.length ? "error" : "success",
      );
      onImported();
    });
  return (
    <>
      <Button disabled={busy} onClick={() => void download()}>
        {t("retail.prices.export")}
      </Button>
      {canConfigure && (
        <Button disabled={busy} onClick={() => file.current?.click()}>
          {t("retail.prices.import")}
        </Button>
      )}
      <input
        ref={file}
        type="file"
        accept=".csv,text/csv"
        hidden
        onChange={(e) => {
          void upload(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </>
  );
}
