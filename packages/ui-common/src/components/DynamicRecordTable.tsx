import { RowActions } from './RowActions';

export interface DynamicRecordField {
  key: string;
  label: string;
}

export interface DynamicRecordRow {
  id: string;
  updatedAt: string;
  data: Record<string, string | number | boolean | null | undefined>;
}

export interface DynamicRecordTableProps<T extends DynamicRecordRow = DynamicRecordRow> {
  fields: DynamicRecordField[];
  rows: T[];
  emptyMessage?: string;
  onEdit: (row: T) => void;
  onDelete: (row: T) => void;
}

function formatValue(value: string | number | boolean | null | undefined) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  return String(value);
}

export function DynamicRecordTable<T extends DynamicRecordRow>({
  fields,
  rows,
  emptyMessage = 'No rows match this table.',
  onEdit,
  onDelete,
}: DynamicRecordTableProps<T>) {
  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
      <table className="w-full text-sm border-collapse text-start">
        <thead className="bg-[var(--view-header)] border-b border-[var(--border)] text-xs font-semibold text-[var(--text-muted)]">
          <tr>
            {fields.map((field) => (
              <th key={field.key} className="px-3 py-2.5 text-start whitespace-nowrap">
                {field.label}
              </th>
            ))}
            <th className="px-3 py-2.5 text-start whitespace-nowrap">Updated</th>
            <th className="px-3 py-2.5 text-end" aria-label="Actions" />
          </tr>
        </thead>
        <tbody className="divide-y divide-[var(--border)] text-[var(--text)]">
          {rows.map((row) => (
            <tr key={row.id} className="hover:bg-[var(--row-hover)] transition-colors">
              {fields.map((field) => (
                <td key={field.key} className="px-3 py-2.5 whitespace-nowrap">
                  {formatValue(row.data[field.key])}
                </td>
              ))}
              <td className="px-3 py-2.5 whitespace-nowrap text-[var(--text-muted)]">
                {new Date(row.updatedAt).toLocaleDateString()}
              </td>
              <td className="px-3 py-2.5 text-end">
                <RowActions onEdit={() => onEdit(row)} onDelete={() => onDelete(row)} />
              </td>
            </tr>
          ))}
          {rows.length === 0 && (
            <tr>
              <td colSpan={fields.length + 2} className="px-3 py-8 text-center text-[var(--text-muted)]">
                {emptyMessage}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
