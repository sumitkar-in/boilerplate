import { useState } from "react";
import { STATEMENT_SECTIONS } from "@boilerplate/contracts";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, type SchemaFieldSpec } from "@boilerplate/ui-common";
import type { Nature } from "../../api";
import type { GroupInput } from "../../api/setup";
import type { GroupOption } from "./groupOptions";

const NATURES: Nature[] = ["asset", "liability", "equity", "income", "expense"];
const NONE = "";

type Props = {
  /** The group being edited, or null for a new one. */
  group: GroupOption | null;
  /** Preselected parent for "add child group". */
  parentId?: string;
  groups: GroupOption[];
  onClose: () => void;
  onSave: (input: GroupInput) => Promise<boolean>;
};

/** A custom group. A child takes its parent's nature (the server enforces it), so nature is asked only at the top. */
export function GroupFormModal({
  group,
  parentId,
  groups,
  onClose,
  onSave,
}: Props) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const editing = group !== null;

  const fields: SchemaFieldSpec[] = [
    {
      key: "name",
      label: t("accounting.chart.groupName"),
      maxLength: 255,
      required: true,
    },
    {
      key: "parentId",
      label: t("accounting.chart.parentGroup"),
      type: "select",
      options: [
        { value: NONE, label: t("accounting.chart.noParent") },
        ...groups
          .filter((g) => g.id !== group?.id)
          .map((g) => ({
            value: g.id,
            label: `${g.name} (${t(`accounting.nature.${g.nature}`)})`,
          })),
      ],
    },
    {
      key: "nature",
      label: t("accounting.chart.natureTopLevel"),
      type: "select",
      disabled: editing,
      options: NATURES.map((n) => ({
        value: n,
        label: t(`accounting.nature.${n}`),
      })),
    },
    { key: "schedule", label: t("accounting.groups.schedule"), maxLength: 120 },
    {
      key: "statementSection",
      label: t("accounting.groups.section"),
      type: "select",
      // A new group's nature is still open, so every section is offered and the server checks the pair.
      options: [
        { value: NONE, label: t("accounting.groups.inherit") },
        ...STATEMENT_SECTIONS.map((s) => ({
          value: s,
          label: t(`accounting.sections.${s}`),
        })),
      ],
    },
  ];

  async function submit(values: Record<string, unknown>) {
    const parent = groups.find((g) => g.id === values.parentId);
    setSaving(true);
    const ok = await onSave({
      name: String(values.name ?? "").trim(),
      parentId: parent?.id ?? null,
      schedule: String(values.schedule ?? "").trim(),
      statementSection: String(values.statementSection || "") || null,
      ...(editing
        ? {}
        : { nature: parent?.nature ?? (values.nature as Nature) }),
    });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <SchemaFormModal
      isOpen
      title={t(
        editing ? "accounting.chart.editGroup" : "accounting.chart.newGroup",
      )}
      fields={fields}
      initial={{
        name: group?.name ?? "",
        parentId: group?.parentId ?? parentId ?? NONE,
        nature: group?.nature ?? "asset",
        schedule: group?.schedule ?? "",
        statementSection: group?.statementSection ?? NONE,
      }}
      isSubmitting={saving}
      cancelLabel={t("accounting.receivables.cancel")}
      saveLabel={t("accounting.receivables.save")}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
