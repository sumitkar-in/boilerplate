import React, { useState, type ReactNode } from 'react';
import { Pencil } from 'lucide-react';

export interface EditableCellOption {
  value: string;
  label: string;
}

export interface EditableCellProps {
  value: string;
  type?: 'text' | 'email' | 'tel' | 'number' | 'select';
  options?: EditableCellOption[];
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
  onCommit: (nextValue: string) => Promise<boolean | void> | boolean | void;
  renderDisplay?: (value: string) => ReactNode;
}

export const EditableCell: React.FC<EditableCellProps> = ({
  value,
  type = 'text',
  options = [],
  placeholder = '—',
  ariaLabel = 'Edit cell',
  disabled = false,
  onCommit,
  renderDisplay,
}) => {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);

  const startEdit = () => {
    if (disabled || saving) return;
    setDraft(value);
    setEditing(true);
  };

  const commit = async (next: string) => {
    const trimmed = type === 'select' ? next : next.trim();
    if (trimmed === value) {
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      await onCommit(trimmed);
    } finally {
      setSaving(false);
      setEditing(false);
    }
  };

  if (editing) {
    if (type === 'select') {
      return (
        <select
          autoFocus
          aria-label={ariaLabel}
          disabled={saving}
          value={draft}
          onChange={(e) => void commit(e.target.value)}
          onBlur={() => setEditing(false)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setEditing(false);
          }}
          className="h-7 rounded border border-[var(--accent)] bg-[var(--surface)] px-2 text-xs text-[var(--text)] focus:outline-none"
        >
          {options.map((opt) => (
            <option key={opt.value} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      );
    }

    return (
      <input
        autoFocus
        type={type}
        aria-label={ariaLabel}
        disabled={saving}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => void commit(draft)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            void commit(draft);
          } else if (e.key === 'Escape') {
            setDraft(value);
            setEditing(false);
          }
        }}
        className="h-7 w-full min-w-[100px] rounded border border-[var(--accent)] bg-[var(--surface)] px-2 text-xs text-[var(--text)] focus:outline-none"
      />
    );
  }

  return (
    <button
      type="button"
      disabled={disabled || saving}
      onClick={startEdit}
      aria-label={`${ariaLabel}: ${value || placeholder}`}
      className={`group inline-flex max-w-full items-center gap-1.5 rounded border border-transparent px-1.5 py-0.5 text-start transition-colors ${
        disabled
          ? 'cursor-default'
          : 'cursor-pointer hover:border-[var(--border)] hover:bg-[var(--surface-soft)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]'
      } ${saving ? 'opacity-60' : ''}`}
    >
      <span className="truncate">
        {renderDisplay ? renderDisplay(value) : value || <span className="text-[var(--text-muted)]">{placeholder}</span>}
      </span>
      {!disabled && (
        <Pencil
          size={11}
          aria-hidden="true"
          className="shrink-0 text-[var(--text-muted)] opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        />
      )}
    </button>
  );
};
