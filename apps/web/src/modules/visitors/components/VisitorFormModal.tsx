import { SchemaFormModal, type SchemaFieldSpec } from "@boilerplate/ui-common";
import type { Visitor, VisitorInput } from "../api";

type VisitorFormModalProps = {
  isOpen: boolean;
  visitor: Visitor | null;
  isSubmitting: boolean;
  onClose: () => void;
  onSubmit: (input: VisitorInput) => void;
};

function getDefaultEntryTime(): string {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

const FIELDS: SchemaFieldSpec[] = [
  { key: "name", label: "Name", required: true },
  { key: "phone", label: "Phone", required: true },
  { key: "email", label: "Email", type: "email", required: true },
  {
    key: "entryTime",
    label: "Entry Time",
    type: "datetime-local",
    required: true,
  },
];

export function VisitorFormModal({
  isOpen,
  visitor,
  isSubmitting,
  onClose,
  onSubmit,
}: VisitorFormModalProps) {
  const initial = isOpen
    ? {
        name: visitor?.name ?? "",
        phone: visitor?.phone ?? "",
        email: visitor?.email ?? "",
        entryTime: visitor?.entryTime
          ? new Date(visitor.entryTime).toISOString().slice(0, 16)
          : getDefaultEntryTime(),
      }
    : null;

  return (
    <SchemaFormModal
      isOpen={isOpen}
      title={visitor ? "Edit Visitor" : "Create Visitor"}
      fields={FIELDS}
      initial={initial}
      isSubmitting={isSubmitting}
      saveLabel={isSubmitting ? "Saving..." : "Save Visitor"}
      onClose={onClose}
      onSubmit={(values) =>
        onSubmit({
          name: String(values.name ?? ""),
          phone: String(values.phone ?? ""),
          email: String(values.email ?? ""),
          entryTime: new Date(String(values.entryTime)).toISOString(),
        })
      }
    />
  );
}
