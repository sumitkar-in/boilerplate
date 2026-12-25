import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PAYROLL_PERQUISITE_KINDS } from "@boilerplate/contracts";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { allPayees } from "../api/payroll";
import { addPerquisite } from "../api/perquisites";
import { thisMonth } from "./money";

/** A benefit in kind: taxed with the month's pay, never paid. */
export function PerquisiteModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const { data: payees } = useAsyncData(allPayees, failed);
  const [saving, setSaving] = useState(false);
  if (!payees) return null;

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    const text = (k: string) => String(v[k] ?? "").trim();
    try {
      await addPerquisite({
        employeeId: v.employeeId,
        kind: v.kind,
        month: text("month"),
        currency: text("currency").toUpperCase(),
        valueMinor: text("valueMinor"),
        recoveredMinor: text("recoveredMinor") || "0",
        ...(text("description") && { description: text("description") }),
      });
      showToast(t("payroll.saved"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SchemaFormModal
      isOpen
      title={t("payroll.perquisites.add")}
      cancelLabel={t("payroll.cancel")}
      saveLabel={t("payroll.save")}
      isSubmitting={saving}
      columns={2}
      initial={{ currency: "INR", month: thisMonth() }}
      fields={[
        {
          key: "employeeId",
          label: t("payroll.adjustments.employee"),
          type: "select",
          required: true,
          options: [
            { value: "", label: t("payroll.none") },
            ...payees.map((p) => ({
              value: p.employeeId,
              label: `${p.employeeCode} ${p.name}`,
            })),
          ],
        },
        {
          key: "kind",
          label: t("payroll.adjustments.kind"),
          type: "select",
          required: true,
          options: [
            { value: "", label: t("payroll.none") },
            ...PAYROLL_PERQUISITE_KINDS.map((k) => ({
              value: k,
              label: t(`payroll.perquisites.kinds.${k}`),
            })),
          ],
        },
        {
          key: "month",
          label: t("payroll.runs.month"),
          required: true,
          placeholder: "YYYY-MM",
        },
        { key: "currency", label: t("payroll.pay.currency"), required: true },
        {
          key: "valueMinor",
          label: t("payroll.perquisites.value"),
          required: true,
          placeholder: t("payroll.minorHint"),
        },
        {
          key: "recoveredMinor",
          label: t("payroll.perquisites.recovered"),
          placeholder: t("payroll.minorHint"),
        },
        { key: "description", label: t("payroll.adjustments.reason") },
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
