import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, useToast } from "@boilerplate/ui-common";
import {
  HR_IDENTIFIER_KINDS,
  HR_PAYROLL_STATUSES,
  type HrIdentifierKind,
} from "@boilerplate/contracts";
import { addPayrollStatus, setIdentifier, updateProfile } from "../api/hrms";

export type ProfileAction = "leave" | "identifier" | "payroll";

/** One small form per action on a profile: record a leaving date, set an identifier, add a payroll status. */
export function ProfileActionModal({
  employeeId,
  action,
  onClose,
  onDone,
}: {
  employeeId: string;
  action: ProfileAction;
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const opts = (values: readonly string[], base: string) =>
    values.map((v) => ({ value: v, label: t(`${base}.${v}`) }));

  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      if (action === "leave")
        await updateProfile(employeeId, {
          leavingDate: String(v.leavingDate).trim(),
        });
      else if (action === "payroll")
        await addPayrollStatus(employeeId, {
          status: v.status,
          effectiveMonth: String(v.effectiveMonth).trim(),
          remarks: String(v.remarks ?? "").trim() || undefined,
        });
      else {
        const r = await setIdentifier(employeeId, {
          kind: v.kind as HrIdentifierKind,
          value: String(v.value),
        });
        for (const w of r.warnings) showToast(w.message, "info");
      }
      showToast(t("hrms.saved"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(e instanceof Error ? e.message : t("hrms.loadFailed"), "error");
    } finally {
      setSaving(false);
    }
  }

  const fields =
    action === "leave"
      ? [
          {
            key: "leavingDate",
            label: t("hrms.profiles.leavingDate"),
            required: true,
            placeholder: "YYYY-MM-DD",
          },
        ]
      : action === "payroll"
        ? [
            {
              key: "status",
              label: t("hrms.profiles.status"),
              type: "select" as const,
              required: true,
              options: opts(HR_PAYROLL_STATUSES, "hrms.payrollStatuses"),
            },
            {
              key: "effectiveMonth",
              label: t("hrms.payroll.month"),
              required: true,
              placeholder: "YYYY-MM",
            },
            { key: "remarks", label: t("hrms.payroll.remarks") },
          ]
        : [
            {
              key: "kind",
              label: t("hrms.identifiers.kind"),
              type: "select" as const,
              required: true,
              options: opts(HR_IDENTIFIER_KINDS, "hrms.identifierKinds"),
            },
            {
              key: "value",
              label: t("hrms.identifiers.value"),
              required: true,
            },
          ];
  return (
    <SchemaFormModal
      isOpen
      title={t(`hrms.actions.${action}`)}
      cancelLabel={t("hrms.cancel")}
      saveLabel={t("hrms.save")}
      isSubmitting={saving}
      initial={{}}
      fields={fields}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
