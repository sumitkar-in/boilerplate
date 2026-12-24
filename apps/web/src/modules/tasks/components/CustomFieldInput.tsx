import { Input, Select } from "@boilerplate/ui-common";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { TaskCustomField } from "../api";

/** Renders a custom field by its type. Typed values are committed on blur, choices on change. */
export function CustomFieldInput({
  field,
  value,
  onCommit,
}: {
  field: TaskCustomField;
  value: string;
  onCommit: (value: string) => void;
}) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(value);
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    setDraft(value);
  }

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
    <Input
      label={field.label}
      type={field.type}
      value={draft}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={() => draft !== value && onCommit(draft)}
    />
  );
}
