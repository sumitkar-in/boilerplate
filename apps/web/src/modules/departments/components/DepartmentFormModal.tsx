import { useTranslation } from "react-i18next";
import { SchemaFormModal } from "@boilerplate/ui-common";
import type { Department, DepartmentInput } from "../api";

type DepartmentFormModalProps = {
  isOpen: boolean;
  department: Department | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (input: DepartmentInput) => void;
};

export function DepartmentFormModal({
  isOpen,
  department,
  isSubmitting,
  onClose,
  onSubmit,
}: DepartmentFormModalProps) {
  const { t } = useTranslation();

  return (
    <SchemaFormModal
      isOpen={isOpen}
      title={
        department
          ? t("departments.editModalTitle")
          : t("departments.createModalTitle")
      }
      fields={[
        { key: "name", label: t("departments.nameLabel"), required: true },
        {
          key: "description",
          label: t("departments.descriptionLabel"),
          type: "textarea",
        },
      ]}
      initial={
        isOpen
          ? {
              name: department?.name ?? "",
              description: department?.description ?? "",
            }
          : null
      }
      isSubmitting={isSubmitting}
      cancelLabel={t("departments.cancel")}
      saveLabel={isSubmitting ? t("departments.saving") : t("departments.save")}
      onClose={onClose}
      onSubmit={(values) =>
        onSubmit({
          name: String(values.name ?? "").trim(),
          description: values.description
            ? String(values.description).trim()
            : undefined,
        })
      }
    />
  );
}
