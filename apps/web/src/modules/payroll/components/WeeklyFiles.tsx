import { useTranslation } from "react-i18next";
import { Button, useToast } from "@boilerplate/ui-common";
import type { WeeklyPayRow } from "../api/claims";
import { weeklyFile, weeklyFileAgain } from "../api/payroll";
import { saveBlob } from "./money";

/** The bank file for wages paid and not yet in one, and the earlier files of the week again. */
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
  const waiting = rows.some((r) => r.status === "paid" && !r.paymentBatchId);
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
      {waiting && (
        <Button
          size="sm"
          onClick={() => void save(() => weeklyFile(weekStart))}
        >
          {t("payroll.weekly.bankFile")}
        </Button>
      )}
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
