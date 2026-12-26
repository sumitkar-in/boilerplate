import { useCallback } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import type { WeeklyPayRow } from "../api/claims";
import { allLedgers, weeklyFile, weeklyFileAgain } from "../api/payroll";
import { saveBlob } from "./money";

/**
 * A bank file for each ledger wages left from that are not yet in one, named so that cash is not sent to the
 * bank, and the earlier files of the week again.
 */
export function WeeklyFiles({
  weekStart,
  rows,
  onDone,
}: {
  weekStart: string;
  rows: WeeklyPayRow[];
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const load = useCallback(() => allLedgers(), []);
  const { data: ledgers } = useAsyncData(load, t("payroll.loadFailed"));
  const waiting = [
    ...new Set(
      rows.flatMap((r) =>
        r.status === "paid" && !r.paymentBatchId && r.paidLedgerId
          ? [r.paidLedgerId]
          : [],
      ),
    ),
  ];
  const batches = [
    ...new Set(
      rows.flatMap((r) =>
        r.status === "paid" && r.paymentBatchId ? [r.paymentBatchId] : [],
      ),
    ),
  ];

  async function save(file: () => Promise<Blob>) {
    try {
      saveBlob(await file(), `wages-${weekStart}.csv`);
      onDone();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("payroll.loadFailed"),
        "error",
      );
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {waiting.map((id) => (
        <Button
          key={id}
          size="sm"
          onClick={() => void save(() => weeklyFile(weekStart, id))}
        >
          {t("payroll.weekly.bankFile", {
            ledger: ledgers?.find((l) => l.id === id)?.name ?? "",
          })}
        </Button>
      ))}
      {batches.map((id, i) => (
        <Button
          key={id}
          size="sm"
          variant="ghost"
          onClick={() => void save(() => weeklyFileAgain(id))}
        >
          {t("payroll.weekly.fileAgain", { number: i + 1 })}
        </Button>
      ))}
    </div>
  );
}
