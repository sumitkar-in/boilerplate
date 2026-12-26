import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  parseMajorToMinor,
  SchemaFormModal,
  useToast,
} from "@boilerplate/ui-common";
import { addRule } from "../api/payroll";

/** "up to, amount" a line, in money; the last line has no upper figure. "Up to 10,000" includes 10,000. */
function toSlabs(text: string) {
  let from = "0";
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const [upTo = "", amount = ""] = line.split(",").map((x) => x.trim());
      const to = upTo ? String(BigInt(parseMajorToMinor(upTo)) + 1n) : null;
      const slab = {
        fromMinor: from,
        toMinor: to,
        amountMinor: String(parseMajorToMinor(amount)),
      };
      from = to ?? from;
      return slab;
    });
}

export function PtSlabModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      await addRule({
        key: `pt.${String(v.state).trim()}`,
        value: toSlabs(String(v.slabs)),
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
      title={t("payroll.ptSlabs.add")}
      cancelLabel={t("payroll.cancel")}
      saveLabel={t("payroll.save")}
      isSubmitting={saving}
      initial={{}}
      fields={[
        { key: "state", label: t("payroll.settings.ptState"), required: true },
        {
          key: "effectiveFrom",
          label: t("payroll.settings.effectiveFrom"),
          required: true,
          placeholder: "YYYY-MM-DD",
        },
        { key: "source", label: t("payroll.settings.source") },
        {
          key: "slabs",
          label: t("payroll.ptSlabs.lines"),
          type: "textarea",
          required: true,
          placeholder: t("payroll.ptSlabs.example"),
        },
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
