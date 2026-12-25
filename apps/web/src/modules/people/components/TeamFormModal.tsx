import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { saveTeam, type HrTeam } from "../api/organisation";
import { allEmployees } from "../api/people";

type Props = { row: HrTeam | null; onClose: () => void; onDone: () => void };

export function TeamFormModal({ row, onClose, onDone }: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const { data: employees } = useAsyncData(
    allEmployees,
    t("people.loadFailed"),
  );

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      await saveTeam(row?.id ?? null, {
        name: v.name,
        leadEmployeeId: v.leadEmployeeId || undefined,
        isActive: v.isActive,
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
      title={t("people.teams.title")}
      cancelLabel={t("people.cancel")}
      saveLabel={t("people.save")}
      isSubmitting={saving}
      initial={{
        name: row?.name,
        leadEmployeeId: row?.leadEmployeeId,
        isActive: String(row?.isActive ?? true),
      }}
      fields={[
        { key: "name", label: t("people.masters.name"), required: true },
        {
          key: "leadEmployeeId",
          label: t("people.org.lead"),
          type: "select",
          options: [
            { value: "", label: t("people.masters.none") },
            ...(employees ?? []).map((e) => ({ value: e.id, label: e.name })),
          ],
        },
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
