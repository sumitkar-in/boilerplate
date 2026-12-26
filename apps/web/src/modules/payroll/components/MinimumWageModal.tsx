import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PAYROLL_WAGE_CATEGORIES } from "@boilerplate/contracts";
import { SchemaFormModal, useToast } from "@boilerplate/ui-common";
import { addRule } from "../api/payroll";

const BASES = ["monthlyMinor", "dailyMinor", "hourlyMinor"] as const;

/** One state's rates from a date, as its notification gives them. Blank ones are not checked. */
export function MinimumWageModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const fields = PAYROLL_WAGE_CATEGORIES.flatMap((category) =>
    BASES.map((basis) => ({ key: `${category}_${basis}`, category, basis })),
  );

  async function submit(v: Record<string, unknown>) {
    const rates: Record<string, Record<string, string>> = {};
    for (const { key, category, basis } of fields) {
      const amount = String(v[key] ?? "").trim();
      if (amount) rates[category] = { ...rates[category], [basis]: amount };
    }
    setSaving(true);
    try {
      await addRule({
        key: `min_wage.${String(v.state).trim()}`,
        value: { rates },
        effectiveFrom: String(v.effectiveFrom).trim(),
        source: String(v.source ?? "").trim() || undefined,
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
      title={t("payroll.minimumWage.add")}
      cancelLabel={t("payroll.cancel")}
      saveLabel={t("payroll.save")}
      isSubmitting={saving}
      columns={2}
      initial={{}}
      fields={[
        {
          key: "state",
          label: t("payroll.settings.ptState"),
          required: true,
        },
        {
          key: "effectiveFrom",
          label: t("payroll.settings.effectiveFrom"),
          required: true,
          placeholder: "YYYY-MM-DD",
        },
        { key: "source", label: t("payroll.settings.source") },
        ...fields.map((f) => ({
          key: f.key,
          label: `${t(`payroll.minimumWage.categories.${f.category}`)}, ${t(`payroll.minimumWage.${f.basis}`)}`,
          placeholder: t("payroll.minorHint"),
        })),
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
