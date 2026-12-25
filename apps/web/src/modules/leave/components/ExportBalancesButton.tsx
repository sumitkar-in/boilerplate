import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Download } from "lucide-react";
import { Button, useToast } from "@boilerplate/ui-common";
import { exportBalances } from "../api/leave";

export function ExportBalancesButton({ year }: { year: number }) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);

  async function run() {
    setBusy(true);
    try {
      const url = URL.createObjectURL(await exportBalances(year));
      const link = document.createElement("a");
      link.href = url;
      link.download = `leave-balances-${year}.csv`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("leave.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button size="sm" disabled={busy} onClick={() => void run()}>
      <Download size={14} aria-hidden="true" />
      {t("leave.report.export")}
    </Button>
  );
}
