import React, { useState } from 'react';
import { Check, ChevronDown, ChevronRight, Edit2, Settings2, Trash2, X } from 'lucide-react';
import { Button } from './Button';
import { CustomFieldCreator, type CustomFieldCreatorProps } from './CustomFieldCreator';
import { Input } from './FormControls';
import { Modal } from './Modal';
import { Badge } from './StatusIndicators';
import { Switch } from './Switch';

export interface ColumnManagerItem {
  key: string;
  title: string;
  kind?: string;
  customFieldId?: string;
  customFieldLabel?: string;
  typeBadge: string;
}

export interface ColumnManagerModalProps {
  isOpen: boolean;
  title?: string;
  doneLabel?: string;
  visibleCountLabel?: string;
  showAllLabel?: string;
  availableColumnsAriaLabel?: string;
  advancedToggleLabel?: string;
  hideColumnTitle?: string;
  showColumnTitle?: string;
  renameFieldAriaLabel?: string;
  saveTitle?: string;
  cancelTitle?: string;
  removeColumnTitle?: string;
  columns: ColumnManagerItem[];
  visibleColumns: string[];
  onClose: () => void;
  onToggleColumn: (columnKey: string) => void;
  onShowAll: () => void;
  onAddField?: CustomFieldCreatorProps['onAdd'];
  onRenameField?: (id: string, label: string) => Promise<unknown> | unknown;
  onRemoveField?: (id: string) => void;
  customFieldCreatorProps?: Omit<CustomFieldCreatorProps, 'onAdd'>;
}

export const ColumnManagerModal: React.FC<ColumnManagerModalProps> = ({
  isOpen,
  title = 'Manage columns',
  doneLabel = 'Done',
  visibleCountLabel,
  showAllLabel = 'Show all',
  availableColumnsAriaLabel = 'Available columns',
  advancedToggleLabel = 'Custom fields',
  hideColumnTitle = 'Hide column',
  showColumnTitle = 'Show column',
  renameFieldAriaLabel = 'Rename field',
  saveTitle = 'Save',
  cancelTitle = 'Cancel',
  removeColumnTitle = 'Remove column',
  columns,
  visibleColumns,
  onClose,
  onToggleColumn,
  onShowAll,
  onAddField,
  onRenameField,
  onRemoveField,
  customFieldCreatorProps,
}) => {
  const [isAdvancedOpen, setIsAdvancedOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const dataColumns = columns.filter((col) => col.kind !== 'actions');
  const visibleCount = dataColumns.filter((col) => visibleColumns.includes(col.key)).length;

  async function commitRename(col: ColumnManagerItem) {
    if (!col.customFieldId || !onRenameField) return;
    const label = draft.trim();
    if (!label || label === col.customFieldLabel) {
      setEditingId(null);
      return;
    }
    setIsSaving(true);
    const saved = await onRenameField(col.customFieldId, label);
    setIsSaving(false);
    if (saved !== false) setEditingId(null);
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      maxWidth="760px"
      footer={
        <Button variant="primary" onClick={onClose}>
          {doneLabel}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[var(--text-muted)]">
            {visibleCountLabel ?? `${visibleCount} of ${dataColumns.length} visible`}
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={onShowAll}
            disabled={visibleCount === dataColumns.length}
          >
            {showAllLabel}
          </Button>
        </div>

        <div
          className="flex flex-col divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--surface)]"
          aria-label={availableColumnsAriaLabel}
        >
          {dataColumns.map((col) => {
            const visible = visibleColumns.includes(col.key);
            const isEditing = Boolean(col.customFieldId && editingId === col.customFieldId);
            return (
              <div key={col.key} className="flex items-center gap-3 px-3 py-2.5">
                <Switch
                  checked={visible}
                  onChange={() => onToggleColumn(col.key)}
                  ariaLabel={col.title}
                  title={visible ? hideColumnTitle : showColumnTitle}
                />
                {isEditing ? (
                  <div className="flex flex-1 items-center gap-1.5 [&_.ui-field]:mb-0! [&_.ui-field]:flex-1">
                    <Input
                      value={draft}
                      autoFocus
                      disabled={isSaving}
                      onChange={(e) => setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') void commitRename(col);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      aria-label={renameFieldAriaLabel}
                    />
                    <Button variant="ghost" size="sm" onClick={() => void commitRename(col)} disabled={isSaving} title={saveTitle} aria-label={saveTitle}>
                      <Check size={14} aria-hidden="true" />
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setEditingId(null)} disabled={isSaving} title={cancelTitle} aria-label={cancelTitle}>
                      <X size={14} aria-hidden="true" />
                    </Button>
                  </div>
                ) : (
                  <>
                    <span className="flex-1 text-sm font-medium text-[var(--text-h)] text-start">{col.title}</span>
                    <Badge tone={col.customFieldId ? 'info' : 'neutral'}>{col.typeBadge}</Badge>
                    {col.customFieldId && (
                      <div className="flex items-center gap-1">
                        {onRenameField && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              setEditingId(col.customFieldId ?? null);
                              setDraft(col.customFieldLabel ?? col.title);
                            }}
                            title={renameFieldAriaLabel}
                            aria-label={renameFieldAriaLabel}
                          >
                            <Edit2 size={14} aria-hidden="true" />
                          </Button>
                        )}
                        {onRemoveField && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => col.customFieldId && onRemoveField(col.customFieldId)}
                            title={removeColumnTitle}
                            aria-label={removeColumnTitle}
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>

        {onAddField && (
          <div className="rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] p-3">
            <button
              type="button"
              className="flex w-full items-center gap-2 text-xs font-semibold text-[var(--text-h)] hover:text-[var(--accent)] transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)] rounded"
              onClick={() => setIsAdvancedOpen((open) => !open)}
              aria-expanded={isAdvancedOpen}
            >
              {isAdvancedOpen ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
              <Settings2 size={14} aria-hidden="true" />
              <span>{advancedToggleLabel}</span>
            </button>
            {isAdvancedOpen && <CustomFieldCreator onAdd={onAddField} {...customFieldCreatorProps} />}
          </div>
        )}
      </div>
    </Modal>
  );
};
