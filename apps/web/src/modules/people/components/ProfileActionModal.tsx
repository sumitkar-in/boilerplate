import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, useToast } from "@boilerplate/ui-common";
import type { HrIdentifierKind } from "@boilerplate/contracts";
import { actionFields, type ProfileAction } from "./profileActionFields";

export type { ProfileAction };
import {
  addPayrollStatus,
  confirmProfile,
  rejoin,
  setIdentifier,
  updateProfile,
} from "../api/people";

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
  async function submit(v: Record<string, unknown>) {
    setSaving(true);
    try {
      if (action === "confirm")
        await confirmProfile(employeeId, {
          confirmationDate: String(v.confirmationDate).trim(),
        });
      else if (action === "leave")
        await updateProfile(employeeId, {
          leavingDate: String(v.leavingDate).trim(),
          leaveReason: String(v.leaveReason ?? "").trim() || undefined,
        });
      else if (action === "rejoin")
        await rejoin(employeeId, {
          joiningDate: String(v.joiningDate).trim(),
          remarks: String(v.remarks ?? "").trim() || undefined,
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
        if (r.pending) showToast(t("people.bank.held"), "info");
      }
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

  const fields = actionFields(action, t);
  return (
    <SchemaFormModal
      isOpen
      title={t(`people.actions.${action}`)}
      cancelLabel={t("people.cancel")}
      saveLabel={t("people.save")}
      isSubmitting={saving}
      initial={{}}
      fields={fields}
      onClose={onClose}
      onSubmit={(v) => void submit(v)}
    />
  );
}
