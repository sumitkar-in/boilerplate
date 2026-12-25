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
  onSubmit,
  onClose,
  onDone,
  initial,
}: Props) {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [saving, setSaving] = useState(false);
  const [seed] = useState<Record<string, string>>(() => initial ?? {});

  async function submit(values: Record<string, unknown>) {
    setSaving(true);
    try {
      await onSubmit(values);
      showToast(t("attendance.saved"), "success");
      onDone();
      onClose();
    } catch (e) {
      showToast(
        e instanceof Error ? e.message : t("attendance.failed"),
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
      saveLabel={t("attendance.save")}
      cancelLabel={t("attendance.cancel")}
      onClose={onClose}
      onSubmit={(values) => void submit(values)}
    />
  );
}
