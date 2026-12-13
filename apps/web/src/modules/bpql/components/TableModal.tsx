import { TableSchemaModal } from "@boilerplate/ui-common";
import type { BpqlTableInput } from "../api";

export function TableModal({
  isOpen,
  form,
  isSubmitting,
  onClose,
  onChange,
  onSave,
}: {
  isOpen: boolean;
  form: BpqlTableInput;
  isSubmitting: boolean;
  onClose: () => void;
  onChange: (value: BpqlTableInput) => void;
  onSave: () => void;
}) {
  return (
    <TableSchemaModal
      isOpen={isOpen}
      title="BPQL table"
      form={form}
      isSubmitting={isSubmitting}
      onClose={onClose}
      onChange={(next) => onChange(next as BpqlTableInput)}
      onSave={onSave}
    />
  );
}
