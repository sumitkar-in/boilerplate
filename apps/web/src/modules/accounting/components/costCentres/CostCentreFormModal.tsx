import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, type SchemaFieldSpec } from "@boilerplate/ui-common";
import type { CostCentre, CostCentreInput } from "../../api/costCentres";

type Props = {
  centre: CostCentre | null;
  all: CostCentre[];
  onClose: () => void;
  onSave: (input: CostCentreInput) => Promise<boolean>;
};

/** A cost centre. The code is fixed after creation; the parent is optional. */
export function CostCentreFormModal({ centre, all, onClose, onSave }: Props) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const editing = centre !== null;
  const fields: SchemaFieldSpec[] = [
    {
      key: "code",
      label: t("accounting.costCentres.code"),
      maxLength: 64,
      required: !editing,
      disabled: editing,
    },
    {
      key: "name",
      label: t("accounting.costCentres.name"),
      maxLength: 255,
      required: true,
    },
    {
      key: "parentId",
      label: t("accounting.costCentres.parent"),
      type: "select",
      options: [
        { value: "", label: t("accounting.costCentres.noParent") },
        ...all
          .filter((c) => c.id !== centre?.id)
          .map((c) => ({ value: c.id, label: `${c.code} ${c.name}` })),
      ],
    },
    ...(editing
      ? [
          {
            key: "isActive",
            label: t("accounting.costCentres.active"),
            type: "checkbox" as const,
          },
        ]
      : []),
  ];

  async function submit(values: Record<string, unknown>) {
    setSaving(true);
    const text = (k: string) => String(values[k] ?? "").trim();
    const common = { name: text("name"), parentId: text("parentId") || null };
    const ok = await onSave(
      editing
        ? { ...common, isActive: Boolean(values.isActive) }
        : { ...common, code: text("code") },
    );
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <SchemaFormModal
      isOpen
      title={t(
        editing ? "accounting.costCentres.edit" : "accounting.costCentres.new",
      )}
      fields={fields}
      initial={{
        code: centre?.code ?? "",
        name: centre?.name ?? "",
        parentId: centre?.parentId ?? "",
        isActive: String(centre?.isActive ?? true),
      }}
      isSubmitting={saving}
      cancelLabel={t("accounting.receivables.cancel")}
      saveLabel={t("accounting.receivables.save")}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
