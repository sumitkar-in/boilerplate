import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  SchemaFormModal,
  useToast,
  type SchemaFieldSpec,
} from "@boilerplate/ui-common";

type Props = {
  title: string;
  fields: SchemaFieldSpec[];
  initial?: Record<string, string>;
  onSubmit: (values: Record<string, unknown>) => Promise<unknown>;
  onClose: () => void;
  onDone: () => void;
};

/** A schema form that saves, reports the outcome and closes. */
export function FormModal({
  title,
  fields,
  initial,
  onSubmit,
  onClose,
  onDone,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const [seed] = useState(() => initial ?? {});

  async function submit(values: Record<string, unknown>) {
    setSaving(true);
    try {
      await onSubmit(values);
      showToast(t("leave.saved"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("leave.actionFailed"),
        "error",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <SchemaFormModal
      isOpen
      title={title}
      fields={fields}
      initial={seed}
      isSubmitting={saving}
      saveLabel={t("leave.save")}
      cancelLabel={t("leave.cancel")}
      onClose={onClose}
      onSubmit={(values) => void submit(values)}
    />
  );
}
