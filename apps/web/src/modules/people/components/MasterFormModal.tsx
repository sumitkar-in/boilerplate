import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, useToast } from "@boilerplate/ui-common";
import { saveMaster, type HrMaster, type HrMasterKind } from "../api/people";

type Props = {
  kind: HrMasterKind;
  row: HrMaster | null;
  onClose: () => void;
  onDone: () => void;
};

export function MasterFormModal({ kind, row, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const initial = useMemo(
    () => ({
      name: row?.name ?? "",
      level: row?.level == null ? "" : String(row.level),
      isActive: String(row?.isActive ?? true),
    }),
    [row],
  );

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      await saveMaster(kind, row?.id ?? null, {
        name: v.name,
        isActive: v.isActive,
        ...(kind === "grades" && { level: v.level }),
      });
      showToast(t("people.saved"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("people.loadFailed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SchemaFormModal
      isOpen
      title={t(`people.${kind}.title`)}
      cancelLabel={t("people.cancel")}
      saveLabel={t("people.save")}
      isSubmitting={saving}
      initial={initial}
      fields={[
        { key: "name", label: t("people.masters.name"), required: true },
        ...(kind === "grades"
          ? [
              {
                key: "level",
                label: t("people.masters.level"),
                type: "number" as const,
                required: true,
              },
            ]
          : []),
        {
          key: "isActive",
          label: t("people.masters.active"),
          type: "checkbox",
        },
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
