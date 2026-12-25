import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, useToast } from "@boilerplate/ui-common";
import { addRule, type ShiftAllowance } from "../api/payroll";

type Props = {
  shifts: Array<{ id: string; name: string }>;
  current: ShiftAllowance | null;
  onClose: () => void;
  onDone: () => void;
};

/** Amounts per day worked, from a date. Saving adds a dated rule; earlier ones stay for earlier months. */
export function ShiftAllowanceModal({
  shifts,
  current,
  onClose,
  onDone,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const [initial] = useState<Record<string, string>>(() => ({
    ...current?.perDayMinor,
  }));

  async function submit(v: Record<string, unknown>) {
    const perDayMinor = Object.fromEntries(
      shifts
        .map((s) => [s.id, String(v[s.id] ?? "").trim()])
        .filter(([, amount]) => amount !== "" && amount !== "0"),
    );
    setSaving(true);
    try {
      await addRule({
        key: "shift_allowance",
        value: { ...current, perDayMinor },
        effectiveFrom: String(v.effectiveFrom).trim(),
      });
      showToast(t("payroll.saved"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("payroll.loadFailed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SchemaFormModal
      isOpen
      title={t("payroll.shiftAllowance.title")}
      cancelLabel={t("payroll.cancel")}
      saveLabel={t("payroll.save")}
      isSubmitting={saving}
      initial={initial}
      fields={[
        {
          key: "effectiveFrom",
          label: t("payroll.settings.effectiveFrom"),
          required: true,
          placeholder: "YYYY-MM-DD",
        },
        ...shifts.map((s) => ({
          key: s.id,
          label: t("payroll.shiftAllowance.perDay", { shift: s.name }),
          placeholder: t("payroll.minorHint"),
        })),
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
