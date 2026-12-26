import { useState } from "react";
import { useTranslation } from "react-i18next";
import { decimalToMinor } from "@boilerplate/contracts";
import { Button, Card, Input, useToast } from "@boilerplate/ui-common";
import { waitForPartyJob as waitForJob } from "../../api/partiesCsv";
import { importStatement } from "../../api/reconciliation";

const base64Of = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

type Props = {
  bankAccountId: string;
  currency: string;
  onImported: () => void;
};

/** A statement CSV with its opening and closing balance; the worker checks that they add up. */
export function ImportCard({ bankAccountId, currency, onImported }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [opening, setOpening] = useState("");
  const [closing, setClosing] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit() {
    const openingBalanceMinor = decimalToMinor(opening.trim(), currency);
    const closingBalanceMinor = decimalToMinor(closing.trim(), currency);
    if (!file || openingBalanceMinor === null || closingBalanceMinor === null)
      return showToast(t("accounting.reconciliation.needAll"), "error");
    setBusy(true);
    try {
      const { jobId } = await importStatement({
        bankAccountId,
        openingBalanceMinor,
        closingBalanceMinor,
        ...(file.name.toLowerCase().endsWith(".xlsx")
          ? { xlsx: await base64Of(file) }
          : { csv: await file.text() }),
      });
      await waitForJob(jobId);
      showToast(t("accounting.reconciliation.imported"), "success");
      onImported();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={t("accounting.reconciliation.importTitle")}>
      <div className="ui-form ui-form--inline">
        <Input
          type="file"
          accept=".csv,text/csv,.xlsx"
          label={t("accounting.reconciliation.file")}
          onChange={(e) => setFile(e.target.files?.[0] ?? null)}
        />
        <Input
          label={t("accounting.reconciliation.opening")}
          inputMode="decimal"
          value={opening}
          onChange={(e) => setOpening(e.target.value)}
        />
        <Input
          label={t("accounting.reconciliation.closing")}
          inputMode="decimal"
          value={closing}
          onChange={(e) => setClosing(e.target.value)}
        />
        <Button isLoading={busy} onClick={() => void submit()}>
          {t("accounting.reconciliation.import")}
        </Button>
      </div>
      <p className="text-xs text-[var(--text-muted)]">
        {t("accounting.reconciliation.columns")}
      </p>
    </Card>
  );
}
