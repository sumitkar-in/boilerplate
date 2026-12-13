import { useState } from "react";
import { useTranslation } from "react-i18next";
import { PAYROLL_ADJUSTMENT_KINDS } from "@boilerplate/contracts";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { allLedgers, allPayees, createAdjustment } from "../api/payroll";
import { thisMonth } from "./money";

/** An arrear (back pay) or a recovery (a loan or advance instalment) for one employee in one month. */
export function AdjustmentFormModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const { data } = useAsyncData(
    () => Promise.all([allPayees(), allLedgers()]),
    failed,
  );
  const [saving, setSaving] = useState(false);
  if (!data) return null;
  const [payees, ledgers] = data;
  const ledger = (key: string) => ({
    key,
    label: t(`payroll.adjustments.${key}`),
    type: "select" as const,
    required: true,
    options: ledgers.map((l) => ({
      value: l.id,
      label: `${l.code} ${l.name}`,
    })),
  });

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      await createAdjustment({
        employeeId: v.employeeId,
        kind: v.kind,
        amountMinor: String(v.amountMinor).trim(),
        currency: String(v.currency).trim().toUpperCase(),
        reason: String(v.reason).trim(),
        month: String(v.month).trim(),
        taxable: v.kind === "arrear" ? true : undefined,
        expenseLedgerId: v.expenseLedgerId,
        payableLedgerId: v.payableLedgerId,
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
      title={t("payroll.adjustments.new")}
      cancelLabel={t("payroll.cancel")}
      saveLabel={t("payroll.save")}
      isSubmitting={saving}
      columns={2}
      initial={{ kind: "arrear", currency: "INR", month: thisMonth() }}
      fields={[
        {
          key: "employeeId",
          label: t("payroll.adjustments.employee"),
          type: "select",
          required: true,
          options: payees.map((p) => ({
            value: p.employeeId,
            label: `${p.employeeCode} ${p.name}`,
          })),
        },
        {
          key: "kind",
          label: t("payroll.adjustments.kind"),
          type: "select",
          required: true,
          options: PAYROLL_ADJUSTMENT_KINDS.map((k) => ({
            value: k,
            label: t(`payroll.adjustments.kinds.${k}`),
          })),
        },
        {
          key: "amountMinor",
          label: t("payroll.adjustments.amount"),
          required: true,
          placeholder: t("payroll.minorHint"),
        },
        { key: "currency", label: t("payroll.pay.currency"), required: true },
        {
          key: "month",
          label: t("payroll.runs.month"),
          required: true,
          placeholder: "YYYY-MM",
        },
        {
          key: "reason",
          label: t("payroll.adjustments.reason"),
          required: true,
        },
        ledger("expenseLedgerId"),
        ledger("payableLedgerId"),
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
