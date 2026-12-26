import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, MoneyInput, Select } from "@boilerplate/ui-common";
import type { BudgetLine } from "../../api/budgets";
import { spread, type Spread } from "./periods";
import type { BudgetOptions } from "./useBudgetOptions";

const SPREADS: Spread[] = ["annual", "quarterly", "monthly"];
type Props = {
  options: BudgetOptions;
  yearStart: string;
  onAdd: (lines: BudgetLine[]) => void;
};

/** A yearly amount for one account, optionally one centre or branch, cut into periods. */
export function BudgetLineAdder({ options, yearStart, onAdd }: Props) {
  const { t } = useTranslation();
  const [ledgerId, setLedger] = useState("");
  const [costCentreId, setCentre] = useState("");
  const [branchId, setBranch] = useState("");
  const [amount, setAmount] = useState("");
  const [how, setHow] = useState<Spread>("monthly");
  const all = { value: "", label: t("accounting.budgets.all") };

  function add() {
    onAdd(
      spread(ledgerId, yearStart, amount, how, {
        costCentreId: costCentreId || undefined,
        branchId: branchId || undefined,
      }),
    );
    setLedger("");
    setAmount("");
  }

  return (
    <fieldset className="flex flex-wrap items-end gap-2">
      <Select
        label={t("accounting.documents.ledger")}
        value={ledgerId}
        options={[
          { value: "", label: t("accounting.documents.selectLedger") },
          ...options.ledgers.map((l) => ({
            value: l.id,
            label: `${l.code} ${l.name}`,
          })),
        ]}
        onChange={(e) => setLedger(e.target.value)}
      />
      {options.centres.length > 0 && (
        <Select
          label={t("accounting.costCentres.one")}
          value={costCentreId}
          options={[
            all,
            ...options.centres.map((c) => ({ value: c.id, label: c.name })),
          ]}
          onChange={(e) => setCentre(e.target.value)}
        />
      )}
      {options.branches.length > 0 && (
        <Select
          label={t("accounting.budgets.branch")}
          value={branchId}
          options={[
            all,
            ...options.branches.map((b) => ({ value: b.id, label: b.name })),
          ]}
          onChange={(e) => setBranch(e.target.value)}
        />
      )}
      <MoneyInput
        label={t("accounting.budgets.yearAmount")}
        currency={options.currency!}
        value={amount}
        onChange={setAmount}
      />
      <Select
        label={t("accounting.budgets.spread")}
        value={how}
        options={SPREADS.map((s) => ({
          value: s,
          label: t(`accounting.budgets.spreads.${s}`),
        }))}
        onChange={(e) => setHow(e.target.value as Spread)}
      />
      <Button
        size="sm"
        variant="outline"
        disabled={!ledgerId || !amount || !yearStart}
        onClick={add}
      >
        {t("accounting.documents.addItem")}
      </Button>
    </fieldset>
  );
}
