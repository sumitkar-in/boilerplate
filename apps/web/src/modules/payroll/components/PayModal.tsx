import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  PAYROLL_TDS_REGIMES,
  PAYROLL_WAGE_CATEGORIES,
} from "@boilerplate/contracts";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import {
  suggestedStructure,
  assignPay,
  listComponents,
  listStructures,
  payHistory,
  type Payee,
} from "../api/payroll";
import { correctPastMonths } from "./correctPastMonths";

const PREFIX = "amount_";

/** Sets or revises one employee's pay: a structure, an effective date and the monthly amount of each fixed component. */
export function PayModal({
  payee,
  onClose,
  onDone,
}: {
  payee: Payee;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("payroll.loadFailed");
  const { data } = useAsyncData(
    useCallback(
      () =>
        Promise.all([
          listStructures(),
          listComponents(),
          payHistory(payee.employeeId),
          suggestedStructure(
            payee.employeeId,
            new Date().toISOString().slice(0, 10),
          ),
        ]),
      [payee.employeeId],
    ),
    failed,
  );
  const [saving, setSaving] = useState(false);
  if (!data) return null;
  const [structures, components, history, suggestion] = data;
  const fixed = components.filter(
    (c) => c.calc === "fixed" && c.kind === "earning" && c.isActive,
  );
  const last = history[0];

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      const values = fixed
        .filter((c) => String(v[PREFIX + c.code] ?? "").trim())
        .map((c) => ({
          componentId: c.id,
          amountMinor: String(v[PREFIX + c.code]).trim(),
        }));
      await assignPay(payee.employeeId, {
        structureId: v.structureId,
        effectiveFrom: String(v.effectiveFrom).trim(),
        currency: String(v.currency).trim().toUpperCase(),
        tdsRegime: v.tdsRegime || undefined,
        ptState: String(v.ptState ?? "").trim() || undefined,
        payBasis: v.payBasis || undefined,
        // The server refuses weekly on a monthly salary, so it is not sent for one.
        payFrequency:
          v.payBasis === "monthly" ? undefined : v.payFrequency || undefined,
        pensionExempt: v.pensionExempt === true,
        wageCategory: v.wageCategory || undefined,
        values,
      });
      showToast(t("payroll.saved"), "success");
      const note = await correctPastMonths(
        String(v.effectiveFrom).trim(),
        [payee.employeeId],
        t,
      );
      if (note) showToast(note.text, note.type);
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
      title={`${t("payroll.pay.set")}: ${payee.name}`}
      cancelLabel={t("payroll.cancel")}
      saveLabel={t("payroll.save")}
      isSubmitting={saving}
      columns={2}
      initial={{
        structureId: last?.structureId ?? suggestion.structureId ?? undefined,
        currency: last?.currency ?? "INR",
        payBasis: last?.payBasis ?? "monthly",
        payFrequency: last?.payFrequency ?? "monthly",
        pensionExempt: String(last?.pensionExempt ?? false),
        wageCategory: last?.wageCategory ?? "",
      }}
      fields={[
        {
          key: "structureId",
          label: t("payroll.pay.structure"),
          type: "select",
          required: true,
          options: structures.map((s) => ({
            value: s.id,
            label: `${s.code} ${s.name}`,
          })),
        },
        {
          key: "effectiveFrom",
          label: t("payroll.pay.effectiveFrom"),
          required: true,
          placeholder: "YYYY-MM-DD",
        },
        { key: "currency", label: t("payroll.pay.currency"), required: true },
        {
          key: "payBasis",
          label: t("payroll.pay.basis"),
          type: "select",
          options: (["monthly", "daily", "hourly"] as const).map((b) => ({
            value: b,
            label: t(`payroll.pay.bases.${b}`),
          })),
        },
        {
          key: "payFrequency",
          label: t("payroll.pay.frequency"),
          type: "select",
          options: (["monthly", "weekly"] as const).map((v) => ({
            value: v,
            label: t(`payroll.pay.frequencies.${v}`),
          })),
        },
        {
          key: "tdsRegime",
          label: t("payroll.settings.tdsRegime"),
          type: "select",
          options: [
            { value: "", label: t("payroll.pay.useDefault") },
            ...PAYROLL_TDS_REGIMES.map((r) => ({ value: r, label: r })),
          ],
        },
        {
          key: "ptState",
          label: t("payroll.settings.ptState"),
          placeholder: t("payroll.pay.useDefault"),
        },
        {
          key: "wageCategory",
          label: t("payroll.pay.wageCategory"),
          type: "select",
          options: [
            { value: "", label: t("payroll.minimumWage.notChecked") },
            ...PAYROLL_WAGE_CATEGORIES.map((c) => ({
              value: c,
              label: t(`payroll.minimumWage.categories.${c}`),
            })),
          ],
        },
        {
          key: "pensionExempt",
          label: t("payroll.pay.pensionExempt"),
          type: "checkbox",
        },
        ...fixed.map((c) => ({
          key: PREFIX + c.code,
          label: `${c.name} (${c.code})`,
          placeholder: t("payroll.minorHint"),
        })),
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
