import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Input, Select } from "@boilerplate/ui-common";
import type { ReceivableCare } from "../../api/receivableCare";
import type { LedgerChoice } from "./defaultsForm";

type Props = {
  initial: ReceivableCare;
  ledgers: LedgerChoice[];
  canConfigure: boolean;
  onSave: (body: Omit<ReceivableCare, "buckets">) => void;
};

const BP_PER_PERCENT = 100;

export function ReceivableCareForm({
  initial,
  ledgers,
  canConfigure,
  onSave,
}: Props) {
  const { t } = useTranslation();
  const [rates, setRates] = useState(() =>
    initial.buckets.map((_, i) => {
      const bp = initial.provisionRatesBp?.[i];
      return bp === undefined ? "" : String(bp / BP_PER_PERCENT);
    }),
  );
  const [expense, setExpense] = useState(
    initial.provisionExpenseLedgerId ?? "",
  );
  const [held, setHeld] = useState(initial.provisionLedgerId ?? "");
  const [days, setDays] = useState(initial.reminderDays.join(", "));
  const options = (natures: string[]) => [
    { value: "", label: "—" },
    ...ledgers
      .filter((l) => natures.includes(l.nature))
      .map((l) => ({ value: l.id, label: l.name })),
  ];
  const save = () =>
    onSave({
      // No rates at all means no provision; a blank among filled ones counts as nil.
      provisionRatesBp: rates.every((r) => !r.trim())
        ? null
        : rates.map((r) => Math.round(Number(r || 0) * BP_PER_PERCENT)),
      provisionExpenseLedgerId: expense || null,
      provisionLedgerId: held || null,
      reminderDays: days
        .split(",")
        .map((d) => d.trim())
        .filter(Boolean)
        .map(Number),
    });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {initial.buckets.map((label, i) => (
          <Input
            key={label}
            inputMode="decimal"
            label={t("accounting.care.rate", { bucket: label })}
            value={rates[i]}
            disabled={!canConfigure}
            onChange={(e) =>
              setRates((now) =>
                now.map((r, j) => (j === i ? e.target.value : r)),
              )
            }
          />
        ))}
      </div>
      <Select
        label={t("accounting.care.expenseLedger")}
        value={expense}
        disabled={!canConfigure}
        options={options(["expense"])}
        onChange={(e) => setExpense(e.target.value)}
      />
      <Select
        label={t("accounting.care.provisionLedger")}
        value={held}
        disabled={!canConfigure}
        options={options(["asset", "liability"])}
        onChange={(e) => setHeld(e.target.value)}
      />
      <Input
        label={t("accounting.care.reminderDays")}
        value={days}
        disabled={!canConfigure}
        onChange={(e) => setDays(e.target.value)}
      />
      {canConfigure && (
        <div>
          <Button variant="primary" onClick={save}>
            {t("accounting.receivables.save")}
          </Button>
        </div>
      )}
    </div>
  );
}
