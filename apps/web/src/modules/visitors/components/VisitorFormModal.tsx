import { useCallback, useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  SchemaFormModal,
  useAsyncData,
  useFeatureFlag,
  type SchemaFieldSpec,
} from "@boilerplate/ui-common";
import { listHosts, type Visitor, type VisitorInput } from "../api";
import { toFormValues, toInput, type FormMode } from "./visitor-form";

type Props = {
  mode: FormMode;
  visitor: Visitor | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (input: VisitorInput) => void;
};

/** Mounted only while open, so its values are seeded once. */
export function VisitorFormModal({
  mode,
  visitor,
  isSubmitting,
  onClose,
  onSubmit,
}: Props) {
  const { t } = useTranslation();
  const hasEmployees = useFeatureFlag("employees");
  const loadHosts = useCallback(
    () => (hasEmployees ? listHosts() : Promise.resolve([])),
    [hasEmployees],
  );
  const { data: hosts } = useAsyncData(loadHosts, t("visitors.loadFailed"));
  const initial = useMemo(() => toFormValues(visitor), [visitor]);

  const field = (
    key: string,
    extra: Partial<SchemaFieldSpec> = {},
  ): SchemaFieldSpec => ({
    key,
    label: t(`visitors.fields.${key}`),
    ...extra,
  });
  const host: SchemaFieldSpec = hasEmployees
    ? {
        key: "hostEmployeeId",
        label: t("visitors.fields.host"),
        type: "select",
        options: [
          { value: "", label: t("visitors.fields.noHost") },
          ...(hosts ?? []).map((h) => ({ value: h.id, label: h.name })),
        ],
      }
    : { key: "hostName", label: t("visitors.fields.host") };

  return (
    <SchemaFormModal
      isOpen
      columns={2}
      title={t(
        visitor
          ? "visitors.editTitle"
          : mode === "expected"
            ? "visitors.preRegister"
            : "visitors.walkIn",
      )}
      fields={[
        field("name", { required: true, maxLength: 255 }),
        field("phone", { required: true, type: "tel", maxLength: 32 }),
        field("email", { type: "email" }),
        field("company", { maxLength: 255 }),
        host,
        field("purpose", { maxLength: 255 }),
        field("vehicleNumber", { maxLength: 32 }),
        ...(mode === "expected"
          ? [field("expectedAt", { type: "datetime-local", required: true })]
          : []),
        field("notes", { type: "textarea", maxLength: 1000 }),
      ]}
      initial={initial}
      isSubmitting={isSubmitting}
      saveLabel={t("visitors.save")}
      cancelLabel={t("visitors.cancel")}
      onClose={onClose}
      onSubmit={(values) => onSubmit(toInput(values))}
    />
  );
}
