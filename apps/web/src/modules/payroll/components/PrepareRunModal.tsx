import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, useToast } from "@boilerplate/ui-common";
import { allPayees, prepareRun, type PayRunDetail } from "../api/payroll";
import { thisMonth } from "./money";

/** One `CODE days` pair per line, turned into the unpaid days the run needs. */
async function parseUnpaid(text: string) {
  const lines = text
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (!lines.length) return [];
  const byCode = new Map((await allPayees()).map((p) => [p.employeeCode, p]));
  return lines.map((line) => {
    const [code, days] = line.split(/\s+/);
    const who = byCode.get(code);
    if (!who || !/^\d+$/.test(days ?? "")) throw new Error(line);
    return { employeeId: who.employeeId, days: Number(days) };
  });
}

/** Prepares (or re-prepares a draft of) one month's run, with unpaid days typed per employee code. */
export function PrepareRunModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: (run: PayRunDetail) => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      const unpaid = await parseUnpaid(String(v.unpaid ?? ""));
      const run = await prepareRun(
        String(v.month).trim(),
        unpaid,
        v.supplementary === true,
      );
      showToast(t("payroll.runs.prepared"), "success");
      onDone(run);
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
      title={t("payroll.runs.prepare")}
      cancelLabel={t("payroll.cancel")}
      saveLabel={t("payroll.runs.prepare")}
      isSubmitting={saving}
      initial={{ month: thisMonth() }}
      fields={[
        {
          key: "month",
          label: t("payroll.runs.month"),
          required: true,
          placeholder: "YYYY-MM",
        },
        {
          key: "supplementary",
          label: t("payroll.runs.supplementary"),
          type: "checkbox" as const,
        },
        {
          key: "unpaid",
          label: t("payroll.runs.unpaid"),
          type: "textarea",
          placeholder: t("payroll.runs.unpaidHint"),
        },
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
