import { useState } from "react";
import { useTranslation } from "react-i18next";
import { HR_EXIT_KINDS } from "@boilerplate/contracts";
import { Button, Input, Modal, Select } from "@boilerplate/ui-common";
import { EmployeePicker } from "../../../core/components/EmployeePicker";
import { recordExit } from "../api/exits";
import { useExitAct } from "./useExitAct";

const BLANK = {
  employeeId: "",
  kind: "resignation",
  lastWorkingDay: "",
  reason: "",
};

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
  const [form, setForm] = useState(BLANK);
  const set = (key: keyof typeof BLANK) => (v: string) =>
    setForm((f) => ({ ...f, [key]: v }));
  const save = async () => {
    setSaving(true);
    const ok = await act(() => recordExit(form));
    setSaving(false);
    if (!ok) return;
    onDone();
    onClose();
  };

  return (
    <Modal
      isOpen
      maxWidth="520px"
      title={t("people.exits.record")}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("people.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={saving || Object.values(form).some((v) => !v.trim())}
            onClick={() => void save()}
          >
            {t("people.save")}
          </Button>
        </>
      }
    >
      <EmployeePicker
        label={t("people.exits.employee")}
        value={form.employeeId}
        onChange={set("employeeId")}
      />
      <Select
        label={t("people.exits.kind")}
        value={form.kind}
        onChange={(e) => set("kind")(e.target.value)}
        options={HR_EXIT_KINDS.map((k) => ({
          value: k,
          label: t(`people.exits.kinds.${k}`),
        }))}
      />
      <Input
        type="date"
        label={t("people.exits.lastDay")}
        value={form.lastWorkingDay}
        onChange={(e) => set("lastWorkingDay")(e.target.value)}
      />
      <Input
        label={t("people.exits.reason")}
        maxLength={500}
        value={form.reason}
        onChange={(e) => set("reason")(e.target.value)}
      />
    </Modal>
  );
}
