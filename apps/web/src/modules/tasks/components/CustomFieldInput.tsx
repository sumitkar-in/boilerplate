import { Select } from "@boilerplate/ui-common";
import { useTranslation } from "react-i18next";
import type { TaskCustomField } from "../api";
import { SavedInput } from "./SavedInput";

/** Renders a custom field by its type. Typed values are committed on blur, choices on change. */
export function CustomFieldInput({
  field,
  value,
  onCommit,
}: {
  field: TaskCustomField;
  value: string;
  /** Resolves to false when a save was refused. */
  onCommit: (value: string) => unknown;
}) {
  const { t } = useTranslation();

  if (field.type === "select")
    return (
      <Select
        label={field.label}
        value={value}
        options={[
          { value: "", label: t("tasks.none") },
          ...field.options.map((o) => ({ value: o, label: o })),
        ]}
        onChange={(event) => onCommit(event.target.value)}
      />
    );
  return (
    <SavedInput
      label={field.label}
      type={field.type}
      value={value}
      onCommit={onCommit}
    />
  );
}
