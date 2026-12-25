import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PARTY_REGISTRATION_TYPES } from "@boilerplate/contracts";
import { CsvActionButtons, useToast } from "@boilerplate/ui-common";
import {
  downloadPartiesCsv,
  startPartiesExport,
  waitForPartyJob,
  type PartyCsvQuery,
  type PartyCsvSummary,
} from "../../api/partiesCsv";
import { startImport } from "../../api/exports";

type Props = {
  query: PartyCsvQuery;
  canImport: boolean;
  registrationType: string;
  onRegistrationType: (value: string) => void;
  onImported: () => void;
};

/** Registration-type filter and full-dataset CSV import and export, both run by the worker. */
export function PartyToolbarActions({
  query,
  canImport,
  registrationType,
  onRegistrationType,
  onImported,
}: Props) {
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
      const { jobId } = await startPartiesExport(query);
      await waitForPartyJob(jobId);
      const url = URL.createObjectURL(await downloadPartiesCsv(jobId));
      const link = document.createElement("a");
      link.href = url;
      link.download = "parties.csv";
      link.click();
      URL.revokeObjectURL(url);
    });

  const importCsv = (file: File) =>
    run(async () => {
      const { jobId } = await startImport("parties", file);
      const summary = (await waitForPartyJob(jobId)).result as PartyCsvSummary;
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
    <>
      <select
        className="toolbar-select"
        aria-label={t("accounting.parties.registrationType")}
        value={registrationType}
        onChange={(e) => onRegistrationType(e.target.value)}
      >
        <option value="">{t("accounting.parties.anyRegistration")}</option>
        <option value="none">{t("accounting.parties.notChosen")}</option>
        {PARTY_REGISTRATION_TYPES.map((r) => (
          <option key={r} value={r}>
            {t(`accounting.parties.registrationTypes.${r}`)}
          </option>
        ))}
      </select>
      <CsvActionButtons
      accept=".csv,text/csv,.xlsx"
        canImport={canImport}
        busy={busy}
        importLabel={t("accounting.parties.csv.import")}
        exportLabel={t("accounting.parties.csv.export")}
        onImportFile={(file) => void importCsv(file)}
        onExport={() => void exportCsv()}
      />
    </>
  );
}
