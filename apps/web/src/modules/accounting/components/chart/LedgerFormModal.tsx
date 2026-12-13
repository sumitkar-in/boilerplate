import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, type SchemaFieldSpec } from "@boilerplate/ui-common";
import type { ChartLedger } from "../../api";
import type { LedgerInput } from "../../api/setup";
import type { GroupOption } from "./groupOptions";

type Props = {
  ledger: ChartLedger | null;
  /** Preselected group for "add ledger" under a group. */
  groupId?: string;
  groups: GroupOption[];
  onClose: () => void;
  onSave: (input: LedgerInput) => Promise<boolean>;
};

/** A custom ledger. Its nature is its group's nature, so only the group is chosen. */
export function LedgerFormModal({
  ledger,
  groupId,
  groups,
  onClose,
  onSave,
}: Props) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const editing = ledger !== null;

  const fields: SchemaFieldSpec[] = [
    {
      key: "name",
      label: t("accounting.chart.ledgerName"),
      maxLength: 255,
      required: true,
    },
    {
      key: "code",
      label: t("accounting.chart.code"),
      maxLength: 64,
      required: true,
    },
    {
      key: "groupId",
      label: t("accounting.chart.group"),
      type: "select",
      required: true,
      options: [
        { value: "", label: t("accounting.documents.selectLedger") },
        ...groups.map((g) => ({
          value: g.id,
          label: `${g.name} (${t(`accounting.nature.${g.nature}`)})`,
        })),
      ],
    },
    { key: "isContra", label: t("accounting.chart.contra"), type: "checkbox" },
  ];

  async function submit(values: Record<string, unknown>) {
    const group = groups.find((g) => g.id === values.groupId);
    if (!group) return;
    setSaving(true);
    const ok = await onSave({
      name: String(values.name ?? "").trim(),
      code: String(values.code ?? "").trim(),
      groupId: group.id,
      nature: group.nature,
      isContra: Boolean(values.isContra),
    });
    setSaving(false);
    if (ok) onClose();
  }

  return (
    <SchemaFormModal
      isOpen
      title={t(
        editing ? "accounting.chart.editLedger" : "accounting.chart.newLedger",
      )}
      fields={fields}
      initial={{
        name: ledger?.name ?? "",
        code: ledger?.code ?? "",
        groupId: ledger?.groupId ?? groupId ?? "",
        isContra: String(ledger?.isContra ?? false),
      }}
      isSubmitting={saving}
      cancelLabel={t("accounting.receivables.cancel")}
      saveLabel={t("accounting.receivables.save")}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
