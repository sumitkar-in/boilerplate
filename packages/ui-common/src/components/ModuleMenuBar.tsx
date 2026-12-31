import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

export interface ModuleMenuGroup {
  id: string;
  label: string;
  items: Array<{ id: string; label: string }>;
}

export interface ModuleMenuBarProps {
  groups: ModuleMenuGroup[];
  activeId: string;
  onSelect: (id: string) => void;
  ariaLabel?: string;
}

/**
 * Compact classic software menu bar with dropdown menus and a quick-select option.
 */
export const ModuleMenuBar: React.FC<ModuleMenuBarProps> = ({
  groups,
  activeId,
  onSelect,
  ariaLabel = 'Section navigation',
}) => {
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpenGroupId(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenGroupId(null);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const activeGroup = groups.find((g) => g.items.some((i) => i.id === activeId));

  return (
    <div
      ref={rootRef}
      role="menubar"
      aria-label={ariaLabel}
      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[var(--border)] bg-[var(--surface-soft)] px-2 py-1"
    >
      {/* Below md the select below is the whole navigation: the native picker suits a phone, and the
          dropdown menus would not fit. From md up the menus show as before. */}
      <div className="hidden flex-wrap items-center gap-0.5 md:flex">
        {groups.map((group) => {
          const isSingle = group.items.length === 1;
          const isGroupActive = group.items.some((i) => i.id === activeId);
          const isOpen = openGroupId === group.id;

          if (isSingle) {
            const only = group.items[0];
            return (
              <button
                key={group.id}
                type="button"
                role="menuitem"
                aria-current={isGroupActive ? 'page' : undefined}
                onClick={() => {
                  setOpenGroupId(null);
                  onSelect(only.id);
                }}
                className={`rounded px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                  isGroupActive
                    ? 'bg-[var(--accent-bg)] text-[var(--accent)]'
                    : 'text-[var(--text)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-h)]'
                }`}
              >
                {group.label}
              </button>
            );
          }

          return (
            <div key={group.id} className="relative">
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={isOpen}
                onClick={() => setOpenGroupId((cur) => (cur === group.id ? null : group.id))}
                className={`inline-flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                  isGroupActive
                    ? 'bg-[var(--accent-bg)] text-[var(--accent)]'
                    : 'text-[var(--text)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-h)]'
                }`}
              >
                <span>{group.label}</span>
                <ChevronDown size={13} aria-hidden="true" />
              </button>

              {isOpen && (
                <div
                  role="menu"
                  aria-label={group.label}
                  className="absolute top-full start-0 z-50 mt-1 min-w-[190px] rounded-md border border-[var(--border)] bg-[var(--surface)] py-1 shadow-lg"
                >
                  {group.items.map((item) => {
                    const selected = item.id === activeId;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        onClick={() => {
                          setOpenGroupId(null);
                          onSelect(item.id);
                        }}
                        className={`flex w-full items-center justify-between gap-2 px-3 py-1.5 text-start text-xs transition-colors focus-visible:outline-2 focus-visible:outline-[var(--accent)] ${
                          selected
                            ? 'bg-[var(--accent-bg)] font-medium text-[var(--accent)]'
                            : 'text-[var(--text)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-h)]'
                        }`}
                      >
                        <span>{item.label}</span>
                        {selected && <Check size={12} aria-hidden="true" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex w-full items-center gap-2 md:w-auto">
        {activeGroup && activeGroup.items.length > 1 && (
          <span className="hidden sm:inline text-[11px] font-medium text-[var(--text-muted)]">
            {activeGroup.label} /
          </span>
        )}
        <div className="relative min-w-0 flex-1 md:flex-none">
          <select
            aria-label="Go to section"
            value={activeId}
            onChange={(e) => {
              setOpenGroupId(null);
              onSelect(e.target.value);
            }}
            className="module-menu-select h-7 appearance-none rounded border border-[var(--border)] bg-[var(--surface)] ps-2.5 pe-7 text-xs font-medium text-[var(--text-h)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            {groups.map((group) =>
              group.items.length === 1 ? (
                <option key={group.items[0].id} value={group.items[0].id}>
                  {group.items[0].label}
                </option>
              ) : (
                <optgroup key={group.id} label={group.label}>
                  {group.items.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </optgroup>
              ),
            )}
          </select>
          <ChevronDown
            size={13}
            aria-hidden="true"
            className="pointer-events-none absolute end-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
          />
        </div>
      </div>
    </div>
  );
};
