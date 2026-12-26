import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { payWeek, prepareWeek } from "../api/claims";
import { allLedgers } from "../api/payroll";

/** Working a finished week out, then handing the money over from a ledger. */
export function WeekActions({
  weekStart,
  employeeIds,
  onDone,
}: {
  weekStart: string;
  /** Those ticked; everyone prepared if none. */
  employeeIds: string[];
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const load = useCallback(() => allLedgers(), []);
  const { data: ledgers } = useAsyncData(load, failed);
  const [ledger, setLedger] = useState("");

  async function run(work: () => Promise<string>) {
    try {
      showToast(await work(), "success");
      onDone();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }
  const note = (
    count: number,
    skipped: { reason: string }[],
    key: "prepared" | "paid",
  ) => {
    const why = [...new Set(skipped.map((s) => s.reason))]
      .map((r) => t(`payroll.weekly.reasons.${r}`))
      .join(", ");
    return [t(`payroll.weekly.${key}Count`, { count }), why]
      .filter(Boolean)
      .join(". ");
  };

  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size="sm"
        disabled={!weekStart}
        onClick={() =>
          void run(async () => {
            const { rows, skipped } = await prepareWeek(weekStart);
            return note(rows.length, skipped, "prepared");
          })
        }
      >
        {t("payroll.weekly.prepare")}
      </Button>
      <select
        aria-label={t("payroll.weekly.paidFrom")}
        value={ledger}
        onChange={(e) => setLedger(e.target.value)}
      >
        <option value="">{t("payroll.weekly.paidFrom")}</option>
        {ledgers?.map((l) => (
          <option key={l.id} value={l.id}>
            {l.code} {l.name}
          </option>
        ))}
      </select>
      <Button
        size="sm"
        disabled={!ledger || !weekStart}
        onClick={() =>
          void run(async () => {
            const { paid, skipped } = await payWeek({
              weekStart,
              ledgerId: ledger,
              employeeIds: employeeIds.length ? employeeIds : undefined,
            });
            return note(paid, skipped, "paid");
          })
        }
      >
        {employeeIds.length
          ? t("payroll.weekly.paySelected", { count: employeeIds.length })
          : t("payroll.weekly.pay")}
      </Button>
    </div>
  );
}
