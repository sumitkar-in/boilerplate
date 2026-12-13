import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CsvActionButtons, useToast } from "@boilerplate/ui-common";
import {
  exportProfilesCsv,
  importProfilesCsv,
  type HrFilters,
} from "../api/people";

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
      showToast(
        e instanceof Error ? e.message : t("people.loadFailed"),
        "error",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <CsvActionButtons
      busy={busy !== null}
      importLabel={
        busy === "import" ? t("people.importing") : t("people.import")
      }
      exportLabel={
        busy === "export" ? t("people.exporting") : t("people.export")
      }
      onImportFile={(file) =>
        void run("import", async () => {
          const r = await importProfilesCsv(await file.text());
          showToast(
            t("people.importSummary", {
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
