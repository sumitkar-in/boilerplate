import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useToast } from "@boilerplate/ui-common";
import { payBonus } from "../api/claims";
import { thisMonth } from "./money";

export function BonusPay({
  year,
  onDone,
}: {
  year: number;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [month, setMonth] = useState(thisMonth);
  const [busy, setBusy] = useState(false);

  async function pay() {
    setBusy(true);
    try {
      const { created } = await payBonus({ year, month });
      showToast(t("payroll.bonus.created", { count: created }), "success");
      onDone();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("payroll.loadFailed"),
        "error",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      <input
        type="month"
        aria-label={t("payroll.runs.month")}
        value={month}
        onChange={(e) => setMonth(e.target.value)}
      />
      <Button size="sm" disabled={busy || !month} onClick={() => void pay()}>
        {t("payroll.bonus.add")}
      </Button>
    </div>
  );
}
