import React from 'react';
import { Search } from 'lucide-react';

export interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  value,
  onChange,
  placeholder = 'Search...',
  ariaLabel,
  className = '',
}) => (
  <label
    className={`notes-search inline-flex items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm text-[var(--text-h)] focus-within:border-[var(--accent)] focus-within:ring-2 focus-within:ring-[var(--ring)] ${className}`.trim()}
  >
    <Search size={16} className="text-[var(--text-muted)] shrink-0" aria-hidden="true" />
    <input
      type="search"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      aria-label={ariaLabel ?? placeholder}
      className="w-full min-h-0 border-0 bg-transparent p-0 focus:outline-none focus:ring-0"
    />
  </label>
);
