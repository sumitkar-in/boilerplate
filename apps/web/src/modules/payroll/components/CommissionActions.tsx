import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAsyncData, useToast } from "@boilerplate/ui-common";
import { payCommission, setCommissionRate } from "../api/claims";
import { allLedgers } from "../api/payroll";
import { thisMonth } from "./money";

/** The rate sales earn from a date, and putting what is shown into a month's pay. */
export function CommissionActions({
  upTo,
  onDone,
}: {
  upTo: string;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const load = useCallback(() => allLedgers(), []);
  const { data: ledgers } = useAsyncData(load, failed);
  const [percent, setPercent] = useState("");
  const [from, setFrom] = useState("");
  const [month, setMonth] = useState(thisMonth);
  const [ledger, setLedger] = useState("");

  async function run(work: () => Promise<string>) {
    try {
      showToast(await work(), "success");
      onDone();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <input
        inputMode="decimal"
        aria-label={t("payroll.commission.rate")}
        placeholder={t("payroll.commission.rate")}
        value={percent}
        onChange={(e) => setPercent(e.target.value)}
      />
      <input
        type="date"
        aria-label={t("payroll.settings.effectiveFrom")}
        value={from}
        onChange={(e) => setFrom(e.target.value)}
      />
      <Button
        size="sm"
        disabled={!percent || !from}
        onClick={() =>
          void run(async () => {
            await setCommissionRate({
              key: "commission",
              effectiveFrom: from,
              value: { rateBp: Math.round(Number(percent) * 100) },
            });
            return t("payroll.saved");
          })
        }
      >
        {t("payroll.commission.setRate")}
      </Button>
      <input
        type="month"
        aria-label={t("payroll.runs.month")}
        value={month}
        onChange={(e) => setMonth(e.target.value)}
      />
      <select
        aria-label={t("payroll.claims.expenseLedger")}
        value={ledger}
        onChange={(e) => setLedger(e.target.value)}
      >
        <option value="">{t("payroll.claims.expenseLedger")}</option>
        {ledgers?.map((l) => (
          <option key={l.id} value={l.id}>
            {l.code} {l.name}
          </option>
        ))}
      </select>
      <Button
        size="sm"
        disabled={!ledger || !month}
        onClick={() =>
          void run(async () => {
            const { created } = await payCommission({
              upTo,
              month,
              expenseLedgerId: ledger,
            });
            return t("payroll.bonus.created", { count: created });
          })
        }
      >
        {t("payroll.bonus.add")}
      </Button>
    </div>
  );
}
