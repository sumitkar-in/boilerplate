import { DynamicRecordTable } from "@boilerplate/ui-common";
import type { BpqlRow, BpqlTable } from "../api";

export function BpqlDataTable({
  table,
  rows,
  onEdit,
  onDelete,
}: {
  table: BpqlTable;
  rows: BpqlRow[];
  onEdit: (row: BpqlRow) => void;
  onDelete: (row: BpqlRow) => void;
}) {
  return (
    <DynamicRecordTable
      fields={table.fields}
      rows={rows}
      onEdit={onEdit}
      onDelete={onDelete}
    />
  );
}
