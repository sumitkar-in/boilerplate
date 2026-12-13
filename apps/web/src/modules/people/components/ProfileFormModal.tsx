import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { HR_EMPLOYEE_TYPES } from "@boilerplate/contracts";
import { allEmployees, createProfile } from "../api/people";

/** Gives an existing employee its HR profile; the employee code is issued by the server. */
export function ProfileFormModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const failed = t("people.loadFailed");
  const { data: employees } = useAsyncData(allEmployees, failed);
  const [saving, setSaving] = useState(false);

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      await createProfile({
        employeeId: v.employeeId,
        type: v.type,
        designation: String(v.designation ?? "").trim() || undefined,
        joiningDate: String(v.joiningDate).trim(),
      });
      showToast(t("people.profiles.created"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : failed, "error");
    } finally {
      setSaving(false);
    }
  }

  return (
    <SchemaFormModal
      isOpen
      title={t("people.profiles.new")}
      cancelLabel={t("people.cancel")}
      saveLabel={t("people.save")}
      isSubmitting={saving}
      initial={{ type: "permanent" }}
      fields={[
        {
          key: "employeeId",
          label: t("people.profiles.employee"),
          type: "select",
          required: true,
          options: (employees ?? []).map((e) => ({
            value: e.id,
            label: `${e.name} (${e.email})`,
          })),
        },
        {
          key: "type",
          label: t("people.profiles.type"),
          type: "select",
          required: true,
          options: HR_EMPLOYEE_TYPES.map((x) => ({
            value: x,
            label: t(`people.types.${x}`),
          })),
        },
        { key: "designation", label: t("people.profiles.designation") },
        {
          key: "joiningDate",
          label: t("people.profiles.joiningDate"),
          required: true,
          placeholder: "YYYY-MM-DD",
        },
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
