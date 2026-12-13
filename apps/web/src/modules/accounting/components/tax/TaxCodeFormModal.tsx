import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, type SchemaFieldSpec } from "@boilerplate/ui-common";
import type { RateClass, TaxCode, TaxCodeInput, TaxKind } from "../../api/tax";

type Props = {
  code: TaxCode | null;
  onClose: () => void;
  onSave: (input: TaxCodeInput) => Promise<boolean>;
};

const KINDS: TaxKind[] = ["goods", "service"];
const CLASSES: RateClass[] = [
  "standard",
  "reduced",
  "zero",
  "exempt",
  "out-of-scope",
  "special",
];

/** Create or edit a tax code. The code, kind and rate class are fixed once created; rates are added separately. */
export function TaxCodeFormModal({ code, onClose, onSave }: Props) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const editing = code !== null;

  const fields: SchemaFieldSpec[] = [
    {
      key: "code",
      label: t("accounting.tax.code"),
      maxLength: 32,
      required: !editing,
      disabled: editing,
    },
    {
      key: "name",
      label: t("accounting.tax.name"),
      maxLength: 255,
      required: true,
    },
    {
      key: "kind",
      label: t("accounting.tax.kind"),
      type: "select",
      disabled: editing,
      options: KINDS.map((k) => ({
        value: k,
        label: t(`accounting.tax.kinds.${k}`),
      })),
    },
    {
      key: "rateClass",
      label: t("accounting.tax.rateClass"),
      type: "select",
      disabled: editing,
      options: CLASSES.map((c) => ({
        value: c,
        label: t(`accounting.tax.rateClasses.${c}`),
      })),
    },
    ...(editing
      ? [
          {
            key: "isActive",
            label: t("accounting.tax.active"),
            type: "checkbox" as const,
          },
        ]
      : []),
  ];

  async function submit(values: Record<string, unknown>) {
    setSaving(true);
    const name = String(values.name ?? "").trim();
    const ok = await onSave(
      editing
        ? { name, isActive: Boolean(values.isActive) }
        : {
            code: String(values.code ?? "").trim(),
            name,
            kind: (values.kind as TaxKind) ?? "goods",
            rateClass: (values.rateClass as RateClass) ?? "standard",
          },
    );
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <SchemaFormModal
      isOpen
      title={t(
        editing ? "accounting.tax.editCode" : "accounting.tax.createCode",
      )}
      fields={fields}
      initial={
        code
          ? {
              code: code.code,
              name: code.name,
              kind: code.kind,
              rateClass: code.rateClass,
              isActive: String(code.isActive),
            }
          : { kind: "goods", rateClass: "standard" }
      }
      isSubmitting={saving}
      cancelLabel={t("accounting.receivables.cancel")}
      saveLabel={t("accounting.receivables.save")}
      onClose={onClose}
      onSubmit={(values) => void submit(values)}
    />
  );
}
