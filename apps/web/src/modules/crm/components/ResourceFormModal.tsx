import { useTranslation } from "react-i18next";
import { SchemaFormModal, type SchemaFieldSpec } from "@boilerplate/ui-common";

export type FieldSpec = {
  key: string;
  labelKey: string;
  type?: SchemaFieldSpec["type"];
  required?: boolean;
  options?: Array<{ label: string; value: string }>;
};

type Props = {
  isOpen: boolean;
  titleKey: string;
  fields: FieldSpec[];
  initial: Record<string, string | null | undefined> | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (values: Record<string, unknown>) => void;
};

/** Generic create/edit modal driven by a field spec; empty optional fields are omitted. */
export function ResourceFormModal({
  isOpen,
  titleKey,
  fields,
  initial,
  isSubmitting,
  onClose,
  onSubmit,
}: Props) {
  const { t } = useTranslation();
  return (
    <SchemaFormModal
      isOpen={isOpen}
      title={t(titleKey)}
      fields={fields.map((f) => ({ ...f, label: t(f.labelKey) }))}
      initial={initial}
      isSubmitting={isSubmitting}
      cancelLabel={t("crm.cancel")}
      saveLabel={t("crm.save")}
      onClose={onClose}
      onSubmit={onSubmit}
    />
  );
}
