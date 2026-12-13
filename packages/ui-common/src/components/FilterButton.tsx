import React from 'react';

export interface FilterButtonProps {
  active: boolean;
  label: string;
  count?: number;
  onClick: () => void;
  className?: string;
}

export const FilterButton: React.FC<FilterButtonProps> = ({
  active,
  label,
  count,
  onClick,
  className = '',
}) => (
  <button
    type="button"
    className={`notes-filter-tab inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
      active
        ? 'border-[var(--accent)] bg-[var(--accent-bg)] text-[var(--accent)]'
        : 'border-[var(--border)] bg-[var(--surface)] text-[var(--text)] hover:bg-[var(--surface-hover)]'
    } ${className}`.trim()}
    aria-pressed={active}
    onClick={onClick}
  >
    <span>{label}</span>
    {typeof count === 'number' && <strong className="font-semibold">{count}</strong>}
  </button>
);
