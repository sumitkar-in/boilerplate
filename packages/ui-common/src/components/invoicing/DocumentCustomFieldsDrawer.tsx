import React, { useState } from 'react';
import { Edit2, Info, Plus, Trash2 } from 'lucide-react';
import { Button } from '../Button';
import { Drawer } from '../Drawer';
import { EmptyState } from '../LoadingEmptyStates';
import { Tabs } from '../NavigationLayout';
import { SearchBar } from '../SearchBar';

export type CustomFieldScope =
  | 'items'
  | 'document'
  | 'charges'
  | 'customer'
  | 'vendor'
  | 'company';

export interface DocumentCustomFieldRow {
  id: string;
  scope: CustomFieldScope;
  name: string;
  showInPdf?: boolean;
  showInTotals?: boolean;
  active?: boolean;
  required?: boolean;
  isDefault?: boolean;
  editable?: boolean;
}

export interface DocumentCustomFieldsDrawerProps {
  isOpen: boolean;
  fields: DocumentCustomFieldRow[];
  activeScope?: CustomFieldScope;
  onScopeChange?: (scope: CustomFieldScope) => void;
  onClose: () => void;
  onNewField: (scope: CustomFieldScope) => void;
  onToggleField?: (id: string, key: 'showInPdf' | 'showInTotals' | 'active' | 'required' | 'isDefault', val: boolean) => void;
  onEditField?: (row: DocumentCustomFieldRow) => void;
  onDeleteField?: (id: string) => void;
}

const TABS: Array<{ id: CustomFieldScope; label: string }> = [
  { id: 'items', label: 'Items' },
  { id: 'document', label: 'Document' },
  { id: 'charges', label: 'Additional Charges' },
  { id: 'customer', label: 'Customer' },
  { id: 'vendor', label: 'Vendor' },
  { id: 'company', label: 'Company' },
];

export const DocumentCustomFieldsDrawer: React.FC<DocumentCustomFieldsDrawerProps> = ({
  isOpen,
  fields,
  activeScope,
  onScopeChange,
  onClose,
  onNewField,
  onToggleField,
  onEditField,
  onDeleteField,
}) => {
  const [localScope, setLocalScope] = useState<CustomFieldScope>('items');
  const [search, setSearch] = useState('');
  const scope = activeScope ?? localScope;
  const setScope = (next: CustomFieldScope) => {
    setLocalScope(next);
    onScopeChange?.(next);
  };

  const rows = fields.filter(
    (f) => f.scope === scope && (!search.trim() || f.name.toLowerCase().includes(search.trim().toLowerCase())),
  );
  const isCharges = scope === 'charges';

  return (
    <Drawer isOpen={isOpen} onClose={onClose} title="Custom Fields" width="780px">
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-2 rounded-lg border border-[var(--accent)] bg-[var(--accent-bg)] px-3 py-2 text-xs text-[var(--text-h)]">
          <Info size={15} className="text-[var(--accent)] shrink-0" aria-hidden="true" />
          <span>Only active fields appear on documents.</span>
        </div>

        <Tabs items={TABS} activeId={scope} onChange={(id) => setScope(id as CustomFieldScope)} />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="w-60 max-w-full">
            <SearchBar value={search} onChange={setSearch} placeholder="Search fields" ariaLabel="Search fields" />
          </div>
          <Button variant="primary" size="sm" onClick={() => onNewField(scope)}>
            <Plus size={14} aria-hidden="true" />
            {isCharges ? 'New charge' : 'New field'}
          </Button>
        </div>

        {rows.length === 0 ? (
          <EmptyState title="No data" description={`No ${isCharges ? 'additional charges' : 'custom fields'} configured yet.`} />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--surface)]">
            <table className="w-full text-sm border-collapse text-start">
              <thead className="bg-[var(--view-header)] border-b border-[var(--border)] text-xs font-semibold text-[var(--text-muted)]">
                <tr>
                  <th className="px-3 py-2.5 text-start">Name</th>
                  {isCharges ? (
                    <th className="px-3 py-2.5 text-center">Default</th>
                  ) : (
                    <>
                      <th className="px-3 py-2.5 text-center">Show in PDF</th>
                      <th className="px-3 py-2.5 text-center">Show in Totals</th>
                      <th className="px-3 py-2.5 text-center">Active</th>
                    </>
                  )}
                  <th className="px-3 py-2.5 text-end" aria-label="Actions" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {rows.map((row) => (
                  <tr key={row.id} className="hover:bg-[var(--row-hover)]">
                    <td className="px-3 py-2.5 font-medium text-[var(--text-h)]">{row.name}</td>
                    {isCharges ? (
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-[var(--accent)] rounded border-[var(--border)] cursor-pointer"
                          aria-label={`Default ${row.name}`}
                          checked={Boolean(row.isDefault)}
                          onChange={(e) => onToggleField?.(row.id, 'isDefault', e.target.checked)}
                        />
                      </td>
                    ) : (
                      <>
                        <td className="px-3 py-2.5 text-center">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-[var(--accent)] rounded border-[var(--border)] cursor-pointer"
                            aria-label={`Show ${row.name} in PDF`}
                            checked={Boolean(row.showInPdf)}
                            onChange={(e) => onToggleField?.(row.id, 'showInPdf', e.target.checked)}
                          />
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-[var(--accent)] rounded border-[var(--border)] cursor-pointer"
                            aria-label={`Show ${row.name} in Totals`}
                            checked={Boolean(row.showInTotals)}
                            onChange={(e) => onToggleField?.(row.id, 'showInTotals', e.target.checked)}
                          />
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <input
                            type="checkbox"
                            className="h-4 w-4 accent-[var(--accent)] rounded border-[var(--border)] cursor-pointer"
                            aria-label={`Active ${row.name}`}
                            checked={Boolean(row.active)}
                            onChange={(e) => onToggleField?.(row.id, 'active', e.target.checked)}
                          />
                        </td>
                      </>
                    )}
                    <td className="px-3 py-2.5 text-end">
                      <div className="inline-flex items-center gap-1">
                        {onEditField && (
                          <Button variant="ghost" size="sm" aria-label={`Edit ${row.name}`} onClick={() => onEditField(row)}>
                            <Edit2 size={14} aria-hidden="true" />
                          </Button>
                        )}
                        {onDeleteField && row.editable !== false && (
                          <Button variant="ghost" size="sm" aria-label={`Delete ${row.name}`} onClick={() => onDeleteField(row.id)}>
                            <Trash2 size={14} aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Drawer>
  );
};
