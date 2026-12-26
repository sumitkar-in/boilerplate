import { useCallback, useState } from "react";
import { useTranslation } from "react-i18next";
import { HR_EXIT_KINDS } from "@boilerplate/contracts";
import { SchemaFormModal, useAsyncData } from "@boilerplate/ui-common";
import { recordExit } from "../api/exits";
import { listProfiles } from "../api/people";
import { useExitAct } from "./useExitAct";

/** HR recording an exit for someone: a retirement, a termination or a death as much as a resignation. */
export function RecordExitModal({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const act = useExitAct();
  const [saving, setSaving] = useState(false);
  const load = useCallback(
    () => listProfiles({ limit: 100, offset: 0 }, { status: "active" }),
    [],
  );
  const { data } = useAsyncData(load, t("people.loadFailed"));

  return (
    <SchemaFormModal
      isOpen
      title={t("people.exits.record")}
      cancelLabel={t("people.cancel")}
      saveLabel={t("people.save")}
      isSubmitting={saving}
      initial={{ kind: "resignation" }}
      fields={[
        {
          key: "employeeId",
          label: t("people.exits.employee"),
          type: "select",
          required: true,
          options: (data?.rows ?? []).map((p) => ({
            value: p.employeeId,
            label: p.name,
          })),
        },
        {
          key: "kind",
          label: t("people.exits.kind"),
          type: "select",
          required: true,
          options: HR_EXIT_KINDS.map((k) => ({
            value: k,
            label: t(`people.exits.kinds.${k}`),
          })),
        },
        {
          key: "lastWorkingDay",
          label: t("people.exits.lastDay"),
          required: true,
          placeholder: "YYYY-MM-DD",
        },
        { key: "reason", label: t("people.exits.reason"), required: true },
      ]}
      onClose={onClose}
      onSubmit={(v) => {
        setSaving(true);
        void act(() => recordExit(v)).then((ok) => {
          setSaving(false);
          if (!ok) return;
          onDone();
          onClose();
        });
      }}
    />
  );
}
