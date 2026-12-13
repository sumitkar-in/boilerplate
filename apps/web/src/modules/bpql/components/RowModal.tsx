import { SchemaFormModal, type SchemaFieldSpec } from "@boilerplate/ui-common";
import type { BpqlFieldDefinition, BpqlRowData, BpqlTable } from "../api";

function toSpec(field: BpqlFieldDefinition): SchemaFieldSpec {
  if (field.type === "boolean")
    return {
      key: field.key,
      label: field.label,
      type: "checkbox",
      required: field.required,
    };
  if (field.type === "select") {
    return {
      key: field.key,
      label: field.label,
      type: "select",
      required: field.required,
      options: [
        { value: "", label: "Select" },
        ...(field.options ?? []).map((item) => ({ value: item, label: item })),
      ],
    };
  }
  return {
    key: field.key,
    label: field.label,
    type: field.type === "number" ? "number" : "text",
    required: field.required,
  };
}

export function RowModal({
  isOpen,
  table,
  value,
  isSubmitting,
  onClose,
  onChange: _onChange,
  onSave,
}: {
  isOpen: boolean;
  table: BpqlTable | null;
  value: BpqlRowData;
  isSubmitting: boolean;
  onClose: () => void;
  onChange: (value: BpqlRowData) => void;
  onSave: () => void;
}) {
  const fields = (table?.fields ?? []).map(toSpec);
  const initial = isOpen
    ? Object.fromEntries(
        fields.map((f) => [
          f.key,
          value[f.key] == null ? "" : String(value[f.key]),
        ]),
      )
    : null;

  return (
    <SchemaFormModal
      isOpen={isOpen}
      title={table ? `${table.name} row` : "BPQL row"}
      fields={fields}
      initial={initial}
      isSubmitting={isSubmitting}
      saveLabel={isSubmitting ? "Saving..." : "Save row"}
      onClose={onClose}
      onSubmit={(values) => {
        _onChange(values as BpqlRowData);
        onSave();
      }}
    />
  );
}
