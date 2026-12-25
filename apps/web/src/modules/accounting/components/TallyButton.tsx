import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import { Button, useToast } from "@boilerplate/ui-common";
import { exportForTally } from "../api/tally";
import { saveFile } from "./tax/gstPeriod";

/** Downloads the vouchers of the applied range as a TallyPrime import file. */
export function TallyButton({ from, to }: { from?: string; to?: string }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const run = async (first: string, last: string) => {
    setBusy(true);
    try {
      saveFile(await exportForTally(first, last), `tally-${first}-${last}.xml`);
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("accounting.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={busy || !from || !to}
      title={t("accounting.reports.tallyHint")}
      onClick={() => from && to && void run(from, to)}
    >
      <Download size={14} /> {t("accounting.reports.tally")}
    </Button>
  );
}
