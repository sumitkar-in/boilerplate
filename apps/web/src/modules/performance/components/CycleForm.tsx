import { useState } from "react";
import { useTranslation } from "react-i18next";
import { REVIEW_CADENCES } from "@boilerplate/contracts";
import { Button, Input, Modal, Select } from "@boilerplate/ui-common";
import { openCycle } from "../api/reviews";
import { useAct } from "./useAct";

const BLANK = { name: "", cadence: "annual", periodFrom: "", periodTo: "" };

export function CycleForm({
  onClose,
  onDone,
}: {
  onClose: () => void;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const act = useAct();
  const [form, setForm] = useState(BLANK);
  const [saving, setSaving] = useState(false);
  const set = (key: keyof typeof BLANK) => (v: string) =>
    setForm((f) => ({ ...f, [key]: v }));
  const save = async () => {
    setSaving(true);
    const ok = await act(() => openCycle(form));
    setSaving(false);
    if (!ok) return;
    onDone();
    onClose();
  };
  const field = (key: keyof typeof BLANK, type = "text") => (
    <Input
      type={type}
      label={t(`performance.cycles.${key}`)}
      value={form[key]}
      onChange={(e) => set(key)(e.target.value)}
    />
  );
  return (
    <Modal
      isOpen
      maxWidth="520px"
      title={t("performance.cycles.add")}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t("performance.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={saving || Object.values(form).some((v) => !v.trim())}
            onClick={() => void save()}
          >
            {t("performance.save")}
          </Button>
        </>
      }
    >
      {field("name")}
      <Select
        label={t("performance.cycles.cadence")}
        value={form.cadence}
        onChange={(e) => set("cadence")(e.target.value)}
        options={REVIEW_CADENCES.map((c) => ({
          value: c,
          label: t(`performance.cycles.cadences.${c}`),
        }))}
      />
      {field("periodFrom", "date")}
      {field("periodTo", "date")}
    </Modal>
  );
}
