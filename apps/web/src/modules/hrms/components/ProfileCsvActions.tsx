import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CsvActionButtons, useToast } from "@boilerplate/ui-common";
import {
  exportProfilesCsv,
  importProfilesCsv,
  type HrFilters,
} from "../api/hrms";

/** Full-dataset CSV export and import, run by the worker and polled to completion. */
export function ProfileCsvActions({
  filters,
  onImported,
}: {
  filters: HrFilters;
  onImported: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [busy, setBusy] = useState<"export" | "import" | null>(null);

  async function run(kind: "export" | "import", work: () => Promise<void>) {
    setBusy(kind);
    try {
      await work();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("hrms.loadFailed"), "error");
    } finally {
      setBusy(null);
    }
  }

  return (
    <CsvActionButtons
      busy={busy !== null}
      importLabel={busy === "import" ? t("hrms.importing") : t("hrms.import")}
      exportLabel={busy === "export" ? t("hrms.exporting") : t("hrms.export")}
      onImportFile={(file) =>
        void run("import", async () => {
          const r = await importProfilesCsv(await file.text());
          showToast(
            t("hrms.importSummary", {
              created: r?.created ?? 0,
              skipped: r?.skipped ?? 0,
            }),
            r && r.skipped > 0 ? "info" : "success",
          );
          onImported();
        })
      }
      onExport={() =>
        void run("export", async () => {
          const blob = await exportProfilesCsv(filters);
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = "hr-profiles.csv";
          a.click();
          URL.revokeObjectURL(url);
        })
      }
    />
  );
}
