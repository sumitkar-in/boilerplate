import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, useToast } from "@boilerplate/ui-common";
import type { HrPersonal } from "../api/personal";
import { personalFields, type PersonalForm } from "./personalFields";

export type PersonalSave = Record<
  PersonalForm,
  (values: Record<string, unknown>) => Promise<unknown>
>;

type Props = {
  save: PersonalSave;
  form: PersonalForm;
  personal: HrPersonal | null;
  onClose: () => void;
  onDone: () => void;
};

export function PersonalFormModal({
  save,
  form,
  personal,
  onClose,
  onDone,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const initial = useMemo(
    () => (form === "details" ? { ...personal } : {}),
    [form, personal],
  );

  async function submit(values: Record<string, unknown>) {
    setSaving(true);
    try {
      await save[form](values);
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
      columns={2}
      title={t(`people.personal.forms.${form}`)}
      cancelLabel={t("people.cancel")}
      saveLabel={t("people.save")}
      isSubmitting={saving}
      initial={initial}
      fields={personalFields(form, t)}
      onClose={onClose}
      onSubmit={(values) => void submit(values)}
    />
  );
}
