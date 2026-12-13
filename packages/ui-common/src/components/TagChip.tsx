import React, { type ReactNode } from 'react';
import { Tag, X } from 'lucide-react';

export interface TagChipProps {
  label: string;
  icon?: ReactNode;
  onRemove?: () => void;
  removeLabel?: string;
  className?: string;
}

export const TagChip: React.FC<TagChipProps> = ({
  label,
  icon,
  onRemove,
  removeLabel = 'Remove',
  className = '',
}) => (
  <span
    className={`notes-chip inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--surface-soft)] px-2 py-0.5 text-xs text-[var(--text)] ${className}`.trim()}
  >
    {icon ?? <Tag size={12} aria-hidden="true" />}
    <span>{label}</span>
    {onRemove && (
      <button
        type="button"
        onClick={onRemove}
        aria-label={`${removeLabel} ${label}`}
        title={removeLabel}
        className="inline-flex items-center rounded-full p-0.5 hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
      >
        <X size={12} aria-hidden="true" />
      </button>
    )}
  </span>
);
