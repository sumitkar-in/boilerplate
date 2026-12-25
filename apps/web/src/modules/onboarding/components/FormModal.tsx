import { useState } from "react";
import { useTranslation } from "react-i18next";
import { SchemaFormModal, type SchemaFieldSpec } from "@boilerplate/ui-common";
import { useAct } from "./useAct";

export type FormSpec = {
  title: string;
  fields: SchemaFieldSpec[];
  initial?: Record<string, string>;
  submit: (values: Record<string, unknown>) => Promise<unknown>;
};

export function FormModal({
  form,
  onClose,
  onDone,
}: {
  form: FormSpec;
  onClose: () => void;
  onDone?: () => void;
}) {
  const { t } = useTranslation();
  const act = useAct();
  const [saving, setSaving] = useState(false);

  async function submit(values: Record<string, unknown>) {
    setSaving(true);
    const ok = await act(() => form.submit(values));
    setSaving(false);
    if (!ok) return;
    onDone?.();
    onClose();
  }

  return (
    <SchemaFormModal
      isOpen
      title={form.title}
      fields={form.fields}
      initial={form.initial ?? {}}
      isSubmitting={saving}
      saveLabel={t("onboarding.save")}
      cancelLabel={t("onboarding.cancel")}
      onClose={onClose}
      onSubmit={(values) => void submit(values)}
    />
  );
}
