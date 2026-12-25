import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, useAccess, useAsyncData } from "@boilerplate/ui-common";
import { allShifts, type PayRule, type ShiftAllowance } from "../api/payroll";
import { ShiftAllowanceModal } from "./ShiftAllowanceModal";

const noShifts = () => allShifts().catch(() => []);

/** What a day on each shift adds to pay, by the date it starts from. */
export function ShiftAllowanceSection({
  rules,
  onSaved,
}: {
  rules: PayRule[];
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const { canConfigure } = useAccess();
  const [open, setOpen] = useState(false);
  const { data: shifts } = useAsyncData(noShifts, t("payroll.loadFailed"));
  if (!shifts?.length) return null;
  const dated = rules
    .filter((r) => r.key === "shift_allowance")
    .sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  const amounts = (rule: PayRule) =>
    Object.entries((rule.value as ShiftAllowance).perDayMinor)
      .map(
        ([id, minor]) =>
          `${shifts.find((s) => s.id === id)?.name ?? id}: ${minor}`,
      )
      .join(", ");
  return (
    <div className="mb-4">
      <h3>{t("payroll.shiftAllowance.title")}</h3>
      {dated.length === 0 && <p>{t("payroll.shiftAllowance.empty")}</p>}
      <ul>
        {dated.map((r) => (
          <li key={r.id}>
            {t("payroll.shiftAllowance.from", { date: r.effectiveFrom })}{" "}
            {amounts(r) || t("payroll.none")}
          </li>
        ))}
      </ul>
      {canConfigure && (
        <Button size="sm" onClick={() => setOpen(true)}>
          {t("payroll.shiftAllowance.change")}
        </Button>
      )}
      {open && (
        <ShiftAllowanceModal
          shifts={shifts}
          current={(dated[0]?.value as ShiftAllowance) ?? null}
          onClose={() => setOpen(false)}
          onDone={onSaved}
        />
      )}
    </div>
  );
}
