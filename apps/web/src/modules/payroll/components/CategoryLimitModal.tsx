import { useState } from "react";
import { useTranslation } from "react-i18next";
import { minorToDecimal } from "@boilerplate/contracts";
import {
  parseMajorToMinor,
  SchemaFormModal,
  useToast,
} from "@boilerplate/ui-common";
import { saveCategoryLimits, type Category } from "../api/claims";

/** The most one claim may be, and the most a person may claim in a month. Blank is no limit. */
export function CategoryLimitModal({
  category,
  onClose,
  onDone,
}: {
  category: Category;
  onClose: () => void;
  onDone: () => Promise<unknown>;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);

  async function submit(v: Record<string, unknown>) {
    const minor = (value: unknown) => {
      const typed = String(value ?? "").trim();
      return typed ? parseMajorToMinor(typed) : null;
    };
    setSaving(true);
    try {
      await saveCategoryLimits(category.id, {
        name: category.name,
        expenseLedgerId: category.expenseLedgerId,
        maxClaimMinor: minor(v.maxClaim),
        monthlyLimitMinor: minor(v.monthly),
        limitCurrency: String(v.currency).trim().toUpperCase(),
      });
      await onDone();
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

  // Shown and typed as money; kept in minor units.
  const major = (value: string | null) =>
    value === null
      ? ""
      : minorToDecimal(value, category.limitCurrency ?? "INR");

  return (
    <SchemaFormModal
      isOpen
      title={`${t("payroll.claims.limits")}: ${category.name}`}
      cancelLabel={t("payroll.cancel")}
      saveLabel={t("payroll.save")}
      isSubmitting={saving}
      initial={{
        maxClaim: major(category.maxClaimMinor),
        monthly: major(category.monthlyLimitMinor),
        currency: category.limitCurrency ?? "INR",
      }}
      fields={[
        { key: "maxClaim", label: t("payroll.claims.maxClaim") },
        { key: "monthly", label: t("payroll.claims.monthlyLimit") },
        { key: "currency", label: t("payroll.pay.currency"), required: true },
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
