import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SchemaFormModal,
  useAsyncData,
  useToast,
} from "@boilerplate/ui-common";
import { HR_EMPLOYEE_TYPES, HR_WORK_TIMES } from "@boilerplate/contracts";
import { activeMasters, allEmployees, createProfile } from "../api/people";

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
  const loadMasters = useCallback(
    () => Promise.all([activeMasters("designations"), activeMasters("grades")]),
    [],
  );
  const { data: masters } = useAsyncData(loadMasters, failed);
  const [saving, setSaving] = useState(false);
  const pick = (key: string, label: string, index: 0 | 1) => ({
    key,
    label,
    type: "select" as const,
    options: [
      { value: "", label: t("people.masters.none") },
      ...(masters?.[index] ?? []).map((m) => ({ value: m.id, label: m.name })),
    ],
  });

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      await createProfile({
        employeeId: v.employeeId,
        type: v.type,
        workTime: v.workTime,
        designationId: v.designationId || undefined,
        gradeId: v.gradeId || undefined,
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
      initial={{ type: "permanent", workTime: "full_time" }}
      fields={[
        {
          key: "employeeId",
          label: t("people.profiles.employee"),
          type: "select",
          required: true,
          options: [
            { value: "", label: t("people.masters.none") },
            ...(employees ?? []).map((e) => ({
              value: e.id,
              label: `${e.name} (${e.email})`,
            })),
          ],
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
        {
          key: "workTime",
          label: t("people.profiles.workTime"),
          type: "select",
          required: true,
          options: HR_WORK_TIMES.map((x) => ({
            value: x,
            label: t(`people.workTimes.${x}`),
          })),
        },
        pick("designationId", t("people.profiles.designation"), 0),
        pick("gradeId", t("people.profiles.grade"), 1),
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
