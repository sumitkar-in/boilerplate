import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { HR_EMPLOYEE_TYPES } from "@boilerplate/contracts";
import { allEmployees, createProfile } from "../api/hrms";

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
  const failed = t("hrms.loadFailed");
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
      showToast(t("hrms.profiles.created"), "success");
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
      title={t("hrms.profiles.new")}
      cancelLabel={t("hrms.cancel")}
      saveLabel={t("hrms.save")}
      isSubmitting={saving}
      initial={{ type: "permanent" }}
      fields={[
        {
          key: "employeeId",
          label: t("hrms.profiles.employee"),
          type: "select",
          required: true,
          options: (employees ?? []).map((e) => ({
            value: e.id,
            label: `${e.name} (${e.email})`,
          })),
        },
        {
          key: "type",
          label: t("hrms.profiles.type"),
          type: "select",
          required: true,
          options: HR_EMPLOYEE_TYPES.map((x) => ({
            value: x,
            label: t(`hrms.types.${x}`),
          })),
        },
        { key: "designation", label: t("hrms.profiles.designation") },
        {
          key: "joiningDate",
          label: t("hrms.profiles.joiningDate"),
          required: true,
          placeholder: "YYYY-MM-DD",
        },
      ]}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
