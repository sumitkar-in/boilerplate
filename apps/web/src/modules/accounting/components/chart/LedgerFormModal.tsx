import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, type SchemaFieldSpec } from "@boilerplate/ui-common";
import type { ChartLedger } from "../../api";
import type { LedgerInput } from "../../api/setup";
import type { GroupOption } from "./groupOptions";
import { useCostCentres } from "../costCentres/useCostCentres";

type Props = {
  ledger: ChartLedger | null;
  /** Preselected group for "add ledger" under a group. */
  groupId?: string;
  groups: GroupOption[];
  /** A new ledger that starts as a copy of this one; it gets its own name and code. */
  copyOf?: ChartLedger | null;
  onClose: () => void;
  onSave: (input: LedgerInput) => Promise<boolean>;
};

/** A custom ledger. Its nature is its group's nature, so only the group is chosen. */
export function LedgerFormModal({
  ledger,
  groupId,
  groups,
  copyOf,
  onClose,
  onSave,
}: Props) {
  const { t } = useTranslation();
  const [saving, setSaving] = useState(false);
  const editing = ledger !== null;
  const from = ledger ?? copyOf;
  const centres = useCostCentres().options;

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
    {
      key: "description",
      label: t("accounting.chart.description"),
      maxLength: 500,
    },
    {
      key: "defaultCostCentreId",
      label: t("accounting.chart.defaultCostCentre"),
      type: "select",
      options: [
        { value: "", label: t("accounting.costCentres.choose") },
        ...centres,
      ],
    },
    ...(
      [
        ["isContra", "contra"],
        ["isActive", "active"],
        ["gstApplicable", "gstApplicable"],
        ["tdsApplicable", "tdsApplicable"],
        ["requiresCostCentre", "requiresCostCentre"],
        ["requiresBranch", "requiresBranch"],
      ] as const
    ).map(([key, label]) => ({
      key,
      label: t(`accounting.chart.${label}`),
      type: "checkbox" as const,
    })),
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
      isActive: Boolean(values.isActive),
      description: String(values.description ?? "").trim(),
      gstApplicable: Boolean(values.gstApplicable),
      tdsApplicable: Boolean(values.tdsApplicable),
      requiresCostCentre: Boolean(values.requiresCostCentre),
      requiresBranch: Boolean(values.requiresBranch),
      defaultCostCentreId: String(values.defaultCostCentreId ?? "") || null,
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
        groupId: from?.groupId ?? groupId ?? "",
        description: from?.description ?? "",
        isContra: String(from?.isContra ?? false),
        isActive: String(from?.isActive ?? true),
        gstApplicable: String(from?.gstApplicable ?? false),
        tdsApplicable: String(from?.tdsApplicable ?? false),
        requiresCostCentre: String(from?.requiresCostCentre ?? false),
        requiresBranch: String(from?.requiresBranch ?? false),
        defaultCostCentreId: from?.defaultCostCentreId ?? "",
      }}
      isSubmitting={saving}
      cancelLabel={t("accounting.receivables.cancel")}
      saveLabel={t("accounting.receivables.save")}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
