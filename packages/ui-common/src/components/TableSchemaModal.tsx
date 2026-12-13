import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from './Button';
import { Checkbox, Input, Select, Textarea } from './FormControls';
import { Modal } from './Modal';

export type TableSchemaFieldType = 'text' | 'number' | 'boolean' | 'date' | 'select';

export interface TableSchemaField {
  key: string;
  label: string;
  type: TableSchemaFieldType;
  required?: boolean;
  options?: string[];
}

export interface TableSchemaValue {
  name: string;
  slug: string;
  description?: string;
  fields: TableSchemaField[];
}

const FIELD_TYPES: Array<{ value: TableSchemaFieldType; label: string }> = [
  { value: 'text', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'boolean', label: 'Boolean' },
  { value: 'date', label: 'Date' },
  { value: 'select', label: 'Select' },
];

export interface TableSchemaModalProps {
  isOpen: boolean;
  title?: string;
  form: TableSchemaValue;
  isSubmitting: boolean;
  onClose: () => void;
  onChange: (value: TableSchemaValue) => void;
  onSave: () => void;
}

export const TableSchemaModal: React.FC<TableSchemaModalProps> = ({
  isOpen,
  title = 'Table schema',
  form,
  isSubmitting,
  onClose,
  onChange,
  onSave,
}) => {
  const updateField = (index: number, patch: Partial<TableSchemaField>) =>
    onChange({ ...form, fields: form.fields.map((f, i) => (i === index ? { ...f, ...patch } : f)) });

  const updateFieldType = (index: number, type: TableSchemaFieldType) => {
    const field = form.fields[index];
    updateField(index, {
      type,
      options: type === 'select' ? (field.options?.length ? field.options : ['Option 1']) : undefined,
    });
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      maxWidth="980px"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={onSave} disabled={isSubmitting}>
            {isSubmitting ? 'Saving...' : 'Save table'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input label="Name" value={form.name} onChange={(e) => onChange({ ...form, name: e.target.value })} placeholder="Website Leads" />
          <Input label="Slug" value={form.slug} onChange={(e) => onChange({ ...form, slug: e.target.value })} placeholder="website-leads" />
        </div>
        <Textarea label="Description" value={form.description ?? ''} rows={3} onChange={(e) => onChange({ ...form, description: e.target.value })} />
        <div className="flex flex-col gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-soft)] p-3">
          <span className="text-xs font-semibold text-[var(--text-h)]">Fields</span>
          {form.fields.map((field, index) => (
            <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_140px_1fr_auto_auto] gap-2 items-end" key={index}>
              <Input label="Key" value={field.key} onChange={(e) => updateField(index, { key: e.target.value })} />
              <Input label="Label" value={field.label} onChange={(e) => updateField(index, { label: e.target.value })} />
              <Select label="Type" value={field.type} options={FIELD_TYPES} onChange={(e) => updateFieldType(index, e.target.value as TableSchemaFieldType)} />
              {field.type === 'select' ? (
                <Input
                  label="Options"
                  value={(field.options ?? []).join(', ')}
                  onChange={(e) => updateField(index, { options: e.target.value.split(',').map((item) => item.trim()).filter(Boolean) })}
                  placeholder="New, Qualified, Won"
                />
              ) : (
                <div className="hidden md:block" />
              )}
              <div className="pb-1.5">
                <Checkbox
                  label="Required"
                  checked={Boolean(field.required)}
                  onChange={(e) => updateField(index, { required: e.target.checked })}
                />
              </div>
              <Button
                variant="ghost"
                size="sm"
                aria-label="Remove field"
                onClick={() => onChange({ ...form, fields: form.fields.filter((_, i) => i !== index) })}
              >
                <Trash2 size={14} aria-hidden="true" />
              </Button>
            </div>
          ))}
          <div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onChange({ ...form, fields: [...form.fields, { key: '', label: '', type: 'text' }] })}
            >
              <Plus size={16} aria-hidden="true" /> Add field
            </Button>
          </div>
        </div>
      </div>
    </Modal>
  );
};
