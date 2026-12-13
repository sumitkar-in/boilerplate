import { useState } from "react";
import { useTranslation } from "react-i18next";
import { VOUCHER_KINDS } from "@boilerplate/contracts";
import { SchemaFormModal, type SchemaFieldSpec } from "@boilerplate/ui-common";
import type { VoucherType } from "../../api";
import type { VoucherTypeInput } from "../../api/setup";

type Props = {
  type: VoucherType | null;
  onClose: () => void;
  onSave: (input: VoucherTypeInput) => Promise<boolean>;
};

/** A custom voucher type. Code and kind are fixed after creation; system types are not editable. */
export function VoucherTypeFormModal({ type, onClose, onSave }: Props) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const editing = type !== null;

  const fields: SchemaFieldSpec[] = [
    {
      key: "code",
      label: t("accounting.voucherTypes.code"),
      maxLength: 16,
      required: !editing,
      disabled: editing,
    },
    {
      key: "name",
      label: t("accounting.voucherTypes.name"),
      maxLength: 255,
      required: true,
    },
    {
      key: "kind",
      label: t("accounting.voucherTypes.kind"),
      type: "select",
      disabled: editing,
      options: VOUCHER_KINDS.map((k) => ({
        value: k,
        label: t(`accounting.voucherTypes.kinds.${k}`),
      })),
    },
    ...(editing
      ? [
          {
            key: "isActive",
            label: t("accounting.voucherTypes.active"),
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
            kind: String(values.kind),
          },
    );
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <SchemaFormModal
      isOpen
      title={t(
        editing
          ? "accounting.voucherTypes.editType"
          : "accounting.voucherTypes.newType",
      )}
      fields={fields}
      initial={{
        code: type?.code ?? "",
        name: type?.name ?? "",
        kind: type?.kind ?? VOUCHER_KINDS[0],
        isActive: String(type?.isActive ?? true),
      }}
      isSubmitting={saving}
      cancelLabel={t("accounting.receivables.cancel")}
      saveLabel={t("accounting.receivables.save")}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
