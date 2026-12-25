import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, useToast } from "@boilerplate/ui-common";
import { addChallan } from "../api/returns";

// One deposit can cover up to a quarter's months.
const LINES = [0, 1, 2];

/** A tax deposit and the months of tax it pays. */
export function ChallanModal({
  company,
  onClose,
  onDone,
}: {
  company: string;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    const text = (k: string) => String(v[k] ?? "").trim();
    try {
      await addChallan({
        entityId: company === "main" ? undefined : company,
        bsrCode: text("bsrCode"),
        serial: text("serial"),
        depositedOn: text("depositedOn"),
        amountMinor: text("amountMinor"),
        currency: text("currency").toUpperCase(),
        allocations: LINES.filter((i) => text(`month${i}`)).map((i) => ({
          month: text(`month${i}`),
          amountMinor: text(`amount${i}`),
        })),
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

  const field = (key: string, label: string, placeholder?: string) => ({
    key,
    label,
    placeholder,
    required: true,
  });
  return (
    <SchemaFormModal
      isOpen
      title={t("payroll.returns.addChallan")}
      cancelLabel={t("payroll.cancel")}
      saveLabel={t("payroll.save")}
      isSubmitting={saving}
      columns={2}
      initial={{ currency: "INR" }}
      fields={[
        field("bsrCode", t("payroll.returns.bsrCode")),
        field("serial", t("payroll.returns.serial")),
        field("depositedOn", t("payroll.returns.depositedOn"), "YYYY-MM-DD"),
        field("currency", t("payroll.pay.currency")),
        field(
          "amountMinor",
          t("payroll.adjustments.amount"),
          t("payroll.minorHint"),
        ),
        ...LINES.flatMap((i) => [
          {
            key: `month${i}`,
            label: `${t("payroll.runs.month")} (${i + 1})`,
            placeholder: "YYYY-MM",
            required: i === 0,
          },
          {
            key: `amount${i}`,
            label: `${t("payroll.returns.forMonth")} (${i + 1})`,
            placeholder: t("payroll.minorHint"),
            required: i === 0,
          },
        ]),
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
