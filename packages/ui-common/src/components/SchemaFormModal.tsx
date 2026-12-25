import React, { useId, useState } from 'react';
import { Button } from './Button';
import { Checkbox, Input, Select, Textarea } from './FormControls';
import { Modal } from './Modal';

export interface SchemaFieldSpec {
  key: string;
  label: string;
  type?: 'text' | 'email' | 'tel' | 'textarea' | 'select' | 'number' | 'checkbox' | 'datetime-local';
  required?: boolean;
  disabled?: boolean;
  maxLength?: number;
  placeholder?: string;
  options?: Array<{ label: string; value: string }>;
  colSpan?: 1 | 2;
}

export interface SchemaFormModalProps {
  isOpen: boolean;
  title: string;
  fields: SchemaFieldSpec[];
  initial: Record<string, string | null | undefined> | null;
  isSubmitting: boolean;
  cancelLabel?: string;
  saveLabel?: string;
  columns?: 1 | 2;
  maxWidth?: string;
  onClose: () => void;
  onSubmit: (values: Record<string, unknown>) => void;
}

const seed = (
  fields: SchemaFieldSpec[],
  initial: SchemaFormModalProps['initial'],
) =>
  Object.fromEntries(
    fields.map((f) => [
      f.key,
      initial?.[f.key] == null ? '' : String(initial[f.key]),
    ]),
  );

export const SchemaFormModal: React.FC<SchemaFormModalProps> = ({
  isOpen,
  title,
  fields,
  initial,
  isSubmitting,
  cancelLabel = 'Cancel',
  saveLabel = 'Save',
  columns,
  maxWidth,
  onClose,
  onSubmit,
}) => {
  const formId = useId();
  const [form, setForm] = useState<Record<string, string>>(() => seed(fields, initial));
  // Compared by content: callers build `initial` inline, and a new object with the same values must not wipe what
  // has been typed.
  const initialKey = JSON.stringify(initial ?? null);
  const [lastInitial, setLastInitial] = useState(initialKey);
  if (lastInitial !== initialKey) {
    setLastInitial(initialKey);
    setForm(seed(fields, initial));
  }

  const missing = fields.some((f) => f.required && !form[f.key]?.trim());
  const cols = columns ?? (fields.length >= 6 ? 2 : 1);
  const resolvedMaxWidth = maxWidth ?? (cols === 2 ? '680px' : '520px');

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const values: Record<string, unknown> = {};
    for (const f of fields) {
      const v = form[f.key]?.trim();
      if (f.type === 'checkbox') values[f.key] = v === 'true';
      else if (v && f.type === 'number') values[f.key] = Number(v);
      else if (v) values[f.key] = v;
      else if (initial?.[f.key]) values[f.key] = null;
    }
    onSubmit(values);
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      maxWidth={resolvedMaxWidth}
      footer={
        <>
          <Button type="button" variant="secondary" onClick={onClose}>
            {cancelLabel}
          </Button>
          <Button
            type="submit"
            form={formId}
            variant="primary"
            disabled={isSubmitting || missing}
          >
            {saveLabel}
          </Button>
        </>
      }
    >
      <form
        id={formId}
        onSubmit={submit}
        className={
          cols === 2
            ? 'grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3 [&_.ui-field]:mb-0'
            : 'grid grid-cols-1 gap-3 [&_.ui-field]:mb-0'
        }
      >
        {fields.map((f) => {
          const common = {
            label: f.label,
            value: form[f.key] ?? '',
            required: f.required,
            disabled: f.disabled,
          };
          const set = (v: string) => setForm((c) => ({ ...c, [f.key]: v }));
          const spanClass =
            cols === 2 && (f.colSpan === 2 || (f.type === 'textarea' && f.colSpan !== 1))
              ? 'sm:col-span-2'
              : '';

          if (f.type === 'checkbox') {
            return (
              <div key={f.key} className={`flex items-center pt-1 ${spanClass}`.trim()}>
                <Checkbox
                  label={common.label}
                  checked={common.value === 'true'}
                  disabled={f.disabled}
                  onChange={(e) => set(String(e.target.checked))}
                />
              </div>
            );
          }
          if (f.type === 'textarea') {
            return (
              <div key={f.key} className={spanClass || undefined}>
                <Textarea
                  {...common}
                  maxLength={f.maxLength}
                  placeholder={f.placeholder}
                  onChange={(e) => set(e.target.value)}
                />
              </div>
            );
          }
          if (f.type === 'select') {
            return (
              <div key={f.key} className={spanClass || undefined}>
                <Select
                  {...common}
                  options={f.options ?? []}
                  onChange={(e) => set(e.target.value)}
                />
              </div>
            );
          }
          return (
            <div key={f.key} className={spanClass || undefined}>
              <Input
                {...common}
                type={f.type ?? 'text'}
                maxLength={f.maxLength}
                placeholder={f.placeholder}
                onChange={(e) => set(e.target.value)}
              />
            </div>
          );
        })}
      </form>
    </Modal>
  );
};
