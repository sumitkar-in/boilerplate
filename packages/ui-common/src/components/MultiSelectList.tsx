import React, { useState } from 'react';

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
  /**
   * For lists that grow with the tenant, such as people: names a search field, and keeps the list to a scrolling
   * height. The field appears only when there is enough to search through.
   */
  searchLabel?: string;
}

/** Up to this many options are quicker to read than to search. */
const SEARCH_FROM = 9;

export const MultiSelectList: React.FC<MultiSelectListProps> = ({
  title,
  options,
  selected,
  onChange,
  emptyLabel = 'No options available',
  className = '',
  searchLabel,
}) => {
  const selectedSet = new Set(selected);
  const [search, setSearch] = useState('');
  const searchable = !!searchLabel && options.length >= SEARCH_FROM;
  const wanted = search.trim().toLowerCase();
  // What is chosen stays in sight, and first, whatever is searched for.
  const shown = searchable
    ? [
        ...options.filter((o) => selectedSet.has(o.id)),
        ...options.filter(
          (o) => !selectedSet.has(o.id) && o.label.toLowerCase().includes(wanted),
        ),
      ]
    : options;

  return (
    <fieldset className={`task-people-picker flex flex-col gap-2 border-0 p-0 m-0 ${className}`.trim()}>
      {title && <legend className="text-sm font-semibold text-[var(--text-h)] mb-1">{title}</legend>}
      {searchable && (
        <input
          type="search"
          aria-label={searchLabel}
          placeholder={searchLabel}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={(event) => {
            // Inside a form, Enter would send it.
            if (event.key === 'Enter') event.preventDefault();
          }}
          className="ui-input"
        />
      )}
      {options.length === 0 ? (
        <p className="text-xs text-[var(--text-muted)] m-0">{emptyLabel}</p>
      ) : (
        <div
          className={
            searchable
              ? 'flex max-h-40 flex-row flex-wrap gap-1.5 overflow-y-auto'
              : 'flex flex-col gap-1.5'
          }
        >
          {shown.map((option) => (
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
