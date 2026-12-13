import React from 'react';

export interface MultiSelectOption {
  id: string;
  label: string;
}

export interface MultiSelectListProps {
  title?: string;
  options: MultiSelectOption[];
  selected: string[];
  onChange: (ids: string[]) => void;
  emptyLabel?: string;
  className?: string;
}

export const MultiSelectList: React.FC<MultiSelectListProps> = ({
  title,
  options,
  selected,
  onChange,
  emptyLabel = 'No options available',
  className = '',
}) => {
  const selectedSet = new Set(selected);

  return (
    <fieldset className={`task-people-picker flex flex-col gap-2 border-0 p-0 m-0 ${className}`.trim()}>
      {title && <legend className="text-sm font-semibold text-[var(--text-h)] mb-1">{title}</legend>}
      {options.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)] m-0">{emptyLabel}</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {options.map((option) => (
            <label
              key={option.id}
              className="checkbox-row inline-flex items-center gap-2 text-sm text-[var(--text)] cursor-pointer select-none"
            >
              <input
                type="checkbox"
                checked={selectedSet.has(option.id)}
                onChange={(event) => {
                  onChange(
                    event.target.checked
                      ? [...selected, option.id]
                      : selected.filter((id) => id !== option.id),
                  );
                }}
                className="h-4 w-4 rounded border-[var(--border)] accent-[var(--accent)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              />
              <span>{option.label}</span>
            </label>
          ))}
        </div>
      )}
    </fieldset>
  );
};
